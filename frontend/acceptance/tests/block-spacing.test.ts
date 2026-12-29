import type { Locator } from '@playwright/test';

import { createNativeBlocksPage, openInView } from '../fixtures/pages';
import { editable } from '../fixtures/editor';
import { waitForPlateEditorReady } from './plate';
import { login } from './login';
import { expect, test } from './test';

// The drag handle wraps every block of the editor, so the blocks are no
// siblings there. The space between them must still be the one of the view.

type Node = Record<string, unknown>;

const p = (text: string, extra: Node = {}): Node => ({
  type: 'p',
  children: [{ text }],
  ...extra,
});
const heading = (type: string, text: string): Node => ({
  type,
  children: [{ text }],
});
const item = (text: string, listStyleType = 'disc', indent = 1): Node =>
  p(text, { indent, listStyleType });
const quote = (...texts: string[]): Node => ({
  type: 'blockquote',
  children: texts.map((text) => p(text)),
});

const cases: Record<string, Node[]> = {
  headings: [
    p('Text'),
    heading('h2', 'Two'),
    heading('h3', 'Three'),
    p('Below three'),
    heading('h4', 'Four'),
    item('Item below four'),
    heading('h2', 'Two again'),
    quote('Quote below two'),
    p('End'),
  ],
  lists: [
    p('Text'),
    item('One'),
    item('Two'),
    item('Two, nested', 'disc', 2),
    item('Number', 'decimal', 2),
    item('To-do', 'todo'),
    p('Between'),
    item('Another list', 'decimal'),
    p('End'),
  ],
  quotes: [
    p('Text'),
    quote('First', 'Second', 'Third'),
    p('Between'),
    quote('Short'),
    { type: 'callout', icon: '💡', children: [{ text: 'Callout' }] },
    p('End'),
  ],
  // A heading can be a list item too. The space after it is the one after
  // a heading, not the small one between two list paragraphs.
  'a list item that is a heading': [
    p('Text'),
    { ...heading('h2', 'Heading item'), indent: 1, listStyleType: 'disc' },
    item('Item after the heading'),
    item('Item after an item'),
    p('End'),
  ],
  columns: [
    p('Text'),
    {
      type: 'column_group',
      children: [
        {
          type: 'column',
          width: '50%',
          children: [
            heading('h3', 'Left heading'),
            p('Left text'),
            p('Left text two'),
          ],
        },
        {
          type: 'column',
          width: '50%',
          children: [
            p('Right text'),
            heading('h3', 'Right heading'),
            item('Right item'),
            item('Right item two'),
          ],
        },
      ],
    },
    p('End'),
  ],
};

const textsOf = (nodes: Node[]): string[] =>
  nodes.flatMap((node) =>
    typeof node.text === 'string'
      ? [node.text]
      : textsOf((node.children as Node[] | undefined) ?? []),
  );

/** How far each text is below the first one, in pixels. */
async function offsetsOf(root: Locator, texts: string[]) {
  const tops: Record<string, number> = {};
  for (const text of texts) {
    const box = await root.getByText(text, { exact: true }).boundingBox();
    tops[text] = box!.y;
  }
  return Object.fromEntries(
    texts.map((text) => [text, Math.round(tops[text] - tops[texts[0]])]),
  );
}

test.describe('The space between blocks in the editor and in the view', () => {
  test.describe.configure({ timeout: 30_000 });

  for (const [name, blocks] of Object.entries(cases)) {
    test(`is the same for ${name}`, async ({ page }) => {
      await login(page);
      const path = await createNativeBlocksPage(page, [], { extra: blocks });
      const texts = textsOf(blocks);

      const view = await openInView(page, path);
      const expected = await offsetsOf(view, texts);

      await page.goto(`${path}/edit`, { waitUntil: 'networkidle' });
      await waitForPlateEditorReady(page);
      await expect(
        editable(page).locator('.slate-blockWrapper').first(),
      ).toBeVisible();
      expect(await offsetsOf(editable(page), texts)).toEqual(expected);
    });
  }
});

test('The drag handle is next to the first line of its block', async ({
  page,
}) => {
  await login(page);
  const path = await createNativeBlocksPage(page, [], {
    extra: [p('Text'), heading('h2', 'Heading'), p('Below'), p('End')],
  });
  await page.goto(`${path}/edit`, { waitUntil: 'networkidle' });
  await waitForPlateEditorReady(page);

  for (const name of ['Heading', 'Below', 'End']) {
    const text = editable(page).getByText(name, { exact: true });
    await text.hover();
    const handle = text
      .locator(
        'xpath=ancestor::*[contains(@class, "slate-blockWrapper")][1]/..',
      )
      .locator('button[data-plate-prevent-deselect]');
    await expect
      .poll(async () => {
        const line = (await text.boundingBox())!;
        const box = (await handle.boundingBox())!;
        const middle = line.y + line.height / 2;
        return Math.abs(box.y + box.height / 2 - middle);
      })
      .toBeLessThan(8);
  }
});

test('Text wraps around an image in the block before it', async ({ page }) => {
  await login(page);
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"/>';
  const path = await createNativeBlocksPage(page, [], {
    extra: [
      {
        type: 'ploneBlock',
        '@type': 'plateimage',
        url: `data:image/svg+xml,${encodeURIComponent(svg)}`,
        alt: 'Floating image',
        align: 'left',
        size: 's',
        children: [{ text: '' }],
      },
      p('Next to the image'),
    ],
  });
  await page.goto(`${path}/edit`, { waitUntil: 'networkidle' });
  await waitForPlateEditorReady(page);

  const image = (await editable(page)
    .getByRole('img', { name: 'Floating image' })
    .boundingBox())!;
  const text = (await editable(page)
    .getByText('Next to the image', { exact: true })
    .boundingBox())!;
  expect(text.x).toBeGreaterThanOrEqual(image.x + image.width);
  expect(text.y).toBeLessThan(image.y + image.height);
});

test('The space after a list item that is a quote is the one after a quote', async ({
  page,
}) => {
  await login(page);
  const path = await createNativeBlocksPage(page, [], {
    extra: [
      p('Text'),
      {
        type: 'blockquote',
        indent: 1,
        listStyleType: 'decimal',
        children: [{ text: 'Quote item' }],
      },
      item('Item after the quote'),
      item('Item after an item'),
    ],
  });
  // The space above the block with the text. (The quote itself is higher in
  // the editor, so the places of the blocks can't be compared.)
  const spaceAbove = (root: Locator, text: string) =>
    root.evaluate((element, blockText) => {
      const block = Array.from(element.querySelectorAll('[data-block-type]'))
        .filter((candidate) => candidate.textContent?.trim() === blockText)
        .at(-1)!;
      return getComputedStyle(block).marginTop;
    }, text);
  const gaps = async (root: Locator) => ({
    afterQuote: await spaceAbove(root, 'Item after the quote'),
    afterItem: await spaceAbove(root, 'Item after an item'),
  });

  const expected = await gaps(await openInView(page, path));
  expect(expected).toEqual({ afterQuote: '16px', afterItem: '5px' });

  await page.goto(`${path}/edit`, { waitUntil: 'networkidle' });
  await waitForPlateEditorReady(page);
  await expect(
    editable(page).locator('.slate-blockWrapper').first(),
  ).toBeVisible();
  expect(await gaps(editable(page))).toEqual(expected);
});

test.describe('The space after the title is the same in the editor and in the view', () => {
  test.describe.configure({ timeout: 30_000 });

  const firstBlocks: Record<string, Node> = {
    'a paragraph': p('First'),
    'a heading': heading('h2', 'First'),
    'a small heading': heading('h4', 'First'),
    'a list item': item('First'),
    'a quote': quote('First'),
    'a table': {
      type: 'table',
      children: [
        {
          type: 'tr',
          children: [{ type: 'td', children: [p('First')] }],
        },
      ],
    },
    'a divider': { type: 'hr', children: [{ text: '' }] },
  };

  /** From the bottom of the title to the top of the block after it. */
  const spaceAfterTitle = (root: Locator) =>
    root.evaluate((element) => {
      const [title, first] = Array.from(
        element.querySelectorAll('[data-block-type]'),
      ).filter((block) => !block.parentElement!.closest('[data-block-type]'));
      return Math.round(
        first.getBoundingClientRect().top -
          title.getBoundingClientRect().bottom,
      );
    });

  for (const [name, block] of Object.entries(firstBlocks)) {
    test(`before ${name}`, async ({ page }) => {
      await login(page);
      const path = await createNativeBlocksPage(page, [], {
        extra: [block, p('End')],
      });
      const expected = await spaceAfterTitle(await openInView(page, path));

      await page.goto(`${path}/edit`, { waitUntil: 'networkidle' });
      await waitForPlateEditorReady(page);
      await expect(
        editable(page).locator('.slate-blockWrapper').first(),
      ).toBeVisible();
      expect(await spaceAfterTitle(editable(page))).toBe(expected);
    });
  }
});
