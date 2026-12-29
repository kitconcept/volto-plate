/**
 * The history diff of wiki pages: the difference between two versions of a
 * page, in the split and in the unified view.
 */
import type { Locator, Page } from '@playwright/test';
import { setSelection } from '@platejs/playwright';

import { patchContent } from '../fixtures/csv';
import {
  createDiffPage,
  createPageWithValue,
  openDiff,
  saveVersion,
} from '../fixtures/diff';
import {
  getValue,
  nodeText,
  type EditorHandle,
  type EditorNode,
} from '../fixtures/editor';
import { openInEditor, savePage } from '../fixtures/pages';
import { tableNode } from '../fixtures/tables';
import { createContent } from './content';
import { login } from './login';
import { expect, test } from './test';

test.describe.configure({ timeout: 30_000 });

/** A 1 × 1 pixel PNG. */
const PIXEL_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WnSUs8AAAAASUVORK5CYII=';

/** Puts the caret at the end of the top-level block that starts with `text`. */
async function caretAtEndOf(page: Page, handle: EditorHandle, text: string) {
  const value = await getValue(page, handle);
  const index = value.findIndex((node) => nodeText(node).startsWith(text));
  await setSelection(page, handle, {
    path: [index, 0],
    offset: nodeText(value[index]).length,
  });
  await expectSelectionIn(page, handle, index);
  return index;
}

/** Waits until Slate's selection is inside the top-level block `index`. */
async function expectSelectionIn(
  page: Page,
  handle: EditorHandle,
  index: number,
) {
  await expect
    .poll(() =>
      page.evaluate((editor) => editor.selection?.anchor.path[0], handle),
    )
    .toBe(index);
}

/**
 * Selects the first image block in the editor and opens its sidebar form
 * (the "Block" tab). Returns the field of the caption.
 */
async function selectImageBlock(page: Page) {
  const image = page.locator('.slate-editor img:not(.placeholder)').first();
  const blockTab = page
    .locator('#sidebar .formtabs')
    .getByRole('button', { name: 'Block', exact: true });
  // The description field (the caption) has no accessible name.
  const field = page.locator(
    '#sidebar-properties .field-wrapper-description textarea, #sidebar-properties .field-wrapper-description input',
  );
  await expect(image).toBeVisible();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await image.click({ force: true });
    await blockTab.click({ force: true });
    try {
      await expect(field).toBeVisible({ timeout: 3000 });
      break;
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
  return field;
}

/** The inner container of a table: the frame its width step sets. */
const tableFrameOf = (table: Locator) =>
  table.locator(
    'xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " block-inner-container ")][1]',
  );

test.describe('the history diff of a wiki page', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('the history lists four versions with their change notes', async ({
    page,
  }) => {
    const { contentPath, notes } = await createDiffPage(page);
    await page.goto(`${contentPath}/historyview`, { waitUntil: 'networkidle' });
    for (const note of notes) {
      await expect(page.getByText(note, { exact: true })).toBeVisible();
    }
    for (const version of ['0', '1', '2', '3']) {
      await expect(
        page.locator('table tr td:first-child', {
          hasText: new RegExp(`^${version}$`),
        }),
      ).toHaveCount(1);
    }
  });

  test('text changes, split view: only the changed words are marked', async ({
    page,
  }) => {
    const { contentPath } = await createDiffPage(page);
    await openDiff(page, contentPath, 0, 1, 'split');

    const left = page.locator('.plate-diff-left');
    const right = page.locator('.plate-diff-right');
    await expect(left.locator('del', { hasText: '68' })).toHaveCount(1);
    await expect(right.locator('ins', { hasText: '71' })).toHaveCount(1);
    await expect(left.locator('del', { hasText: 'läuft' })).toHaveCount(1);
    await expect(
      right.locator('ins', { hasText: 'ist abgeschlossen' }),
    ).toHaveCount(1);

    // The new "Beschluss" paragraph: added on the right, empty slot on the left.
    const added = right.locator('.plate-diff-block-insert', {
      hasText: 'Beschluss:',
    });
    await expect(added).toHaveCount(1);
    await expect(added.locator('.plate-diff-label')).toContainText('Added');
    await expect(page.getByText('Not in this version')).toHaveCount(1);

    // Unchanged paragraphs carry no marks.
    await expect(
      page.locator('ins, del').filter({ hasText: 'Teilnehmer' }),
    ).toHaveCount(0);
  });

  test('changed callout and new list item, unified view', async ({ page }) => {
    const { contentPath } = await createDiffPage(page);
    await openDiff(page, contentPath, 1, 2, 'unified');
    const diff = page.locator('.plate-diff-unified');

    // Text and variant changed in the same save: the callout shows once
    // removed ("bis Freitag") and once added ("bis Donnerstag"), each with
    // its label.
    const removed = diff.locator('.plate-diff-block-delete', {
      hasText: 'bis Freitag',
    });
    const added = diff.locator('.plate-diff-block-insert', {
      hasText: 'bis Donnerstag',
    });
    await expect(removed).toHaveCount(1);
    await expect(removed.locator('.plate-diff-label')).toContainText('Removed');
    await expect(added).toHaveCount(1);
    await expect(added.locator('.plate-diff-label')).toContainText('Added');

    const newItem = diff.locator('.plate-diff-block-insert', {
      hasText: 'Clara: Entwurf Zwischenbericht',
    });
    await expect(newItem).toHaveCount(1);
    await expect(newItem.locator('.plate-diff-label')).toContainText('Added');
  });

  test('settings only: no text marked, two "Changed" blocks with old → new', async ({
    page,
  }) => {
    const { contentPath } = await createDiffPage(page);
    await openDiff(page, contentPath, 2, 3, 'unified');
    const diff = page.locator('.plate-diff-unified');

    await expect(diff.locator('ins, del')).toHaveCount(0);
    const changed = diff.locator('.plate-diff-block-update');
    await expect(changed).toHaveCount(2);
    await expect(
      changed.filter({ hasText: 'Diskussion' }).locator('.plate-diff-label'),
    ).toContainText('Alignment: Left → Centred');
    await expect(
      changed
        .filter({ hasText: 'Nächstes Treffen' })
        .locator('.plate-diff-label'),
    ).toContainText('Block type: Paragraph → Quote');
  });

  test('is translated to German', async ({ page }) => {
    await page.context().addCookies([
      {
        name: 'I18N_LANGUAGE',
        value: 'de',
        url: process.env.FRONTEND_URL || 'http://localhost:3000',
      },
    ]);
    const { contentPath } = await createDiffPage(page);
    await openDiff(page, contentPath, 2, 3, 'unified');
    const changed = page.locator(
      '.plate-diff-unified .plate-diff-block-update',
    );
    await expect(
      changed.filter({ hasText: 'Diskussion' }).locator('.plate-diff-label'),
    ).toContainText('Geändert · Ausrichtung: Links → Zentriert');
    await expect(
      changed
        .filter({ hasText: 'Nächstes Treffen' })
        .locator('.plate-diff-label'),
    ).toContainText('Blocktyp: Absatz → Zitat');

    await openDiff(page, contentPath, 0, 1, 'split');
    await expect(page.getByText('Nicht in dieser Version')).toHaveCount(1);
    await expect(
      page.locator('.plate-diff-right .plate-diff-block-insert', {
        hasText: 'Beschluss:',
      }),
    ).toContainText('Hinzugefügt');
  });

  test('an edit made in the editor shows in the diff', async ({ page }) => {
    const { contentPath } = await createDiffPage(page);
    const handle = await openInEditor(page, contentPath);
    await caretAtEndOf(page, handle, 'Die XPS-Messreihe');
    await page.keyboard.type(' Bitte pünktlich.');
    await savePage(page, contentPath);

    await openDiff(page, contentPath, 3, 4, 'unified');
    await expect(
      page.locator('.plate-diff-unified ins', { hasText: 'Bitte pünktlich' }),
    ).toHaveCount(1);
  });

  test('an image with a caption and a width change made in the editor show in the diff', async ({
    page,
  }) => {
    const { contentPath } = await createDiffPage(page);
    const handle = await openInEditor(page, contentPath);

    // A new paragraph after it, turned into an image with a caption.
    const index = await caretAtEndOf(page, handle, 'Die XPS-Messreihe');
    await page.keyboard.press('Enter');
    await expectSelectionIn(page, handle, index + 1);
    await page.keyboard.type('/image');
    await expect(page.getByRole('option', { name: 'Image' })).toBeVisible();
    await page.keyboard.press('Enter');
    // Upload a 1 × 1 pixel PNG through the block's file input.
    const upload = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().includes('/++api++/') &&
        response.request().postData()?.includes('"@type":"Image"') === true,
    );
    await page.locator('.slate-editor input[type="file"]').setInputFiles({
      name: 'messaufbau.png',
      mimeType: 'image/png',
      buffer: Buffer.from(PIXEL_PNG_BASE64, 'base64'),
    });
    await upload;
    await expect
      .poll(async () => (await getValue(page, handle))[index + 1].url)
      .toContain('messaufbau');
    const caption = await selectImageBlock(page);
    await caption.fill('Messaufbau im Labor');
    await expect
      .poll(async () => (await getValue(page, handle))[index + 1].description)
      .toBe('Messaufbau im Labor');
    await savePage(page, contentPath);

    await openDiff(page, contentPath, 3, 4, 'unified');
    const added = page
      .locator('.plate-diff-unified .plate-diff-block-insert')
      .filter({ has: page.locator('img') });
    await expect(added).toHaveCount(1);
    await expect(added.locator('.plate-diff-label')).toContainText('Added');
    await expect(added).toContainText('Messaufbau im Labor');

    // Narrow width for the image, through the sidebar. (Paragraphs allow
    // only the default width in the wiki editor.)
    const handle2 = await openInEditor(page, contentPath);
    await selectImageBlock(page);
    await page
      .locator('#sidebar-properties')
      .locator('.field-wrapper-blockWidth')
      .getByRole('radio', { name: 'Narrow' })
      .click({ force: true });
    await expect
      .poll(async () => (await getValue(page, handle2))[index + 1].blockWidth)
      .toBe('narrow');
    await savePage(page, contentPath);

    await openDiff(page, contentPath, 4, 5, 'unified');
    const changed = page
      .locator('.plate-diff-unified .plate-diff-block-update')
      .filter({ has: page.locator('img') });
    await expect(changed).toHaveCount(1);
    await expect(changed.locator('.plate-diff-label')).toContainText(
      'Width: Standard → Narrow',
    );
  });

  test('a changed word is marked as a whole, not only its changed characters', async ({
    page,
  }) => {
    const paragraph = (text: string) => ({
      id: 'p-plan',
      type: 'p',
      align: 'start',
      blockWidth: 'default',
      children: [{ text }],
    });
    const contentPath = await createPageWithValue(page, {
      contentId: 'whole-words',
      title: 'Whole words',
      value: [
        paragraph(
          'Der Projektplan liegt im Projektportal, Abgabe bis 25.09.2026.',
        ),
      ],
    });
    await saveVersion(
      page,
      contentPath,
      'Whole words',
      [
        paragraph(
          'Der Projektplan steht im GreenCat-Portal, Abgabe bis 26.09.2026.',
        ),
      ],
      'Drei Wörter geändert',
    );

    // Character by character this would be "lieg"/"steh", "Projektp"/
    // "GreenCat-P" and "5"/"6".
    const removed = ['liegt', 'Projektportal', '25.09.2026'];
    const added = ['steht', 'GreenCat-Portal', '26.09.2026'];

    await openDiff(page, contentPath, 0, 1, 'split');
    await expect(page.locator('.plate-diff-left del')).toHaveText(removed);
    await expect(page.locator('.plate-diff-right ins')).toHaveText(added);

    await openDiff(page, contentPath, 0, 1, 'unified');
    const unified = page.locator('.plate-diff-unified');
    await expect(unified.locator('del')).toHaveText(removed);
    await expect(unified.locator('ins')).toHaveText(added);
    // Old word first, then the new one; the rest of the paragraph is unmarked.
    await expect(
      unified.locator('[data-slate-node="element"]', {
        hasText: 'Der Projektplan',
      }),
    ).toHaveText(
      'Der Projektplan liegtsteht im ProjektportalGreenCat-Portal, Abgabe bis 25.09.202626.09.2026.',
    );
  });

  test('a version made by a comment shows no change', async ({ page }) => {
    const paragraph = (...children: EditorNode[]) => ({
      id: 'p-words',
      type: 'p',
      blockWidth: 'default',
      children,
    });
    const title = 'Commented';
    const contentPath = await createPageWithValue(page, {
      contentId: 'commented',
      title,
      value: [paragraph({ text: 'Some words here' })],
    });
    await saveVersion(
      page,
      contentPath,
      title,
      [
        paragraph(
          { text: 'Some', comment: true, comment_one: true },
          { text: ' words here' },
        ),
      ],
      'Kommentar',
    );

    for (const view of ['split', 'unified'] as const) {
      await openDiff(page, contentPath, 0, 1, view);
      const diff = page.locator(`.plate-diff-${view}`);
      await expect(
        diff.locator(
          'ins, del, .plate-diff-leaf, .plate-diff-block, .plate-diff-empty',
        ),
      ).toHaveCount(0);
      // The commented text is highlighted, as in the view of the page: on
      // the newer side, which has the comment.
      const newer = view === 'split' ? diff.locator('.plate-diff-right') : diff;
      await expect(newer.locator('.slate-comment')).toHaveText('Some');
      await expect(newer.locator('.slate-comment')).toHaveCount(1);
    }
  });

  test('a comment and a change in the same word mark only the change', async ({
    page,
  }) => {
    const paragraph = (...children: EditorNode[]) => ({
      id: 'p-words',
      type: 'p',
      blockWidth: 'default',
      children,
    });
    const title = 'Commented and changed';
    const contentPath = await createPageWithValue(page, {
      contentId: 'commented-changed',
      title,
      value: [paragraph({ text: 'Some words here' })],
    });
    await saveVersion(
      page,
      contentPath,
      title,
      [
        paragraph(
          { text: 'Someone', comment: true, comment_one: true },
          { text: ' words here' },
        ),
      ],
      'Kommentar und Text',
    );

    await openDiff(page, contentPath, 0, 1, 'unified');
    const diff = page.locator('.plate-diff-unified');
    // The word is marked as a whole.
    await expect(diff.locator('del')).toHaveText(['Some']);
    await expect(diff.locator('ins')).toHaveText(['Someone']);
    await expect(diff.locator('.plate-diff-update')).toHaveCount(0);
    await expect(diff.locator('.slate-comment').last()).toHaveText('Someone');
  });

  test('accepting a suggestion shows as a change', async ({ page }) => {
    const paragraph = (...children: EditorNode[]) => ({
      id: 'p-words',
      type: 'p',
      blockWidth: 'default',
      children,
    });
    const title = 'Suggested';
    const contentPath = await createPageWithValue(page, {
      contentId: 'suggested',
      title,
      value: [paragraph({ text: 'Some words here' })],
    });
    // A pending suggestion to insert a word, then its acceptance.
    await saveVersion(
      page,
      contentPath,
      title,
      [
        paragraph(
          { text: 'Some ' },
          {
            text: 'more ',
            suggestion: true,
            suggestion_s1: {
              id: 's1',
              type: 'insert',
              userId: 'admin',
              createdAt: 1767261600000,
            },
          },
          { text: 'words here' },
        ),
      ],
      'Vorschlag',
    );
    await saveVersion(
      page,
      contentPath,
      title,
      [paragraph({ text: 'Some more words here' })],
      'Angenommen',
    );

    await openDiff(page, contentPath, 0, 1, 'unified');
    const diff = page.locator('.plate-diff-unified');
    // The suggested word is added text, and looks like a suggestion.
    await expect(diff.locator('ins.plate-diff-insert')).toHaveText(/^more\s?$/);
    await expect(diff.locator('.slate-suggestion')).toHaveText(/^more\s?$/);

    await openDiff(page, contentPath, 1, 2, 'unified');
    await expect(diff.locator('.plate-diff-update')).toHaveText(/^more\s?$/);
    // In words, without the data of the suggestion.
    await expect(diff.locator('.plate-diff-update')).toHaveAttribute(
      'title',
      'Changed · Suggested insertion accepted',
    );
    await expect(diff.locator('.slate-suggestion')).toHaveCount(0);
  });

  test('a change of the formatting says what changed', async ({ page }) => {
    const paragraph = (bold: boolean) => ({
      id: 'p-words',
      type: 'p',
      blockWidth: 'default',
      children: [
        { text: 'Some ' },
        { text: 'words', ...(bold && { bold: true }) },
        { text: ' here' },
      ],
    });
    const title = 'Formatted';
    const contentPath = await createPageWithValue(page, {
      contentId: 'formatted',
      title,
      value: [paragraph(false)],
    });
    await saveVersion(page, contentPath, title, [paragraph(true)], 'Fett');

    await openDiff(page, contentPath, 0, 1, 'unified');
    const changed = page.locator('.plate-diff-unified .plate-diff-update');
    await expect(changed).toHaveText('words');
    // As a tooltip and for screen readers.
    await expect(changed).toHaveAttribute('title', /^Changed · bold: /);
    await expect(changed).toHaveAttribute(
      'aria-description',
      /^Changed · bold: /,
    );

    // Added and removed words say so too.
    const { contentPath: edited } = await createDiffPage(page);
    await openDiff(page, edited, 0, 1, 'unified');
    const diff = page.locator('.plate-diff-unified');
    await expect(diff.locator('ins').first()).toHaveAttribute('title', 'Added');
    await expect(diff.locator('del').first()).toHaveAttribute(
      'title',
      'Removed',
    );
  });

  test('a moved block shows as removed and as added', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    const paragraph = (id: string, text: string) => ({
      id,
      type: 'p',
      blockWidth: 'default',
      children: [{ text }],
    });
    const [first, second, third] = [
      paragraph('p-1', 'Alpha one'),
      paragraph('p-2', 'Beta two'),
      paragraph('p-3', 'Gamma three'),
    ];
    const title = 'Moved';
    const contentPath = await createPageWithValue(page, {
      contentId: 'moved-block',
      title,
      value: [first, second, third],
    });
    await saveVersion(page, contentPath, title, [second, third, first], 'Zug');

    await openDiff(page, contentPath, 0, 1, 'split');
    await expect(
      page.locator('.plate-diff-left .plate-diff-block-delete', {
        hasText: 'Alpha one',
      }),
    ).toHaveCount(1);
    await expect(
      page.locator('.plate-diff-right .plate-diff-block-insert', {
        hasText: 'Alpha one',
      }),
    ).toHaveCount(1);
    await expect(page.locator('.plate-diff-empty')).toHaveCount(2);
    // The two rows of the block have its id; React must tell them apart.
    expect(errors.filter((text) => text.includes('same key'))).toEqual([]);
  });

  test('a link whose target changed shows the old and the new URL', async ({
    page,
  }) => {
    const OLD_URL = 'https://example.org/portal';
    const NEW_URL = 'https://example.org/portal-neu';
    const paragraph = (url: string) => ({
      id: 'p-plan',
      type: 'p',
      align: 'start',
      blockWidth: 'default',
      children: [
        { text: 'Der Projektplan liegt im ' },
        {
          id: 'l-portal',
          type: 'a',
          url,
          target: '_blank',
          children: [{ text: 'Projektportal' }],
        },
        { text: '.' },
      ],
    });
    const contentPath = await createPageWithValue(page, {
      contentId: 'link-target',
      title: 'Link target',
      value: [paragraph(OLD_URL)],
    });
    await saveVersion(
      page,
      contentPath,
      'Link target',
      [paragraph(NEW_URL)],
      'Link-Ziel geändert',
    );

    await openDiff(page, contentPath, 0, 1, 'split');
    for (const [side, url, mark] of [
      ['.plate-diff-left', OLD_URL, 'del'],
      ['.plate-diff-right', NEW_URL, 'ins'],
    ] as const) {
      const cell = page.locator(side);
      // One visible link per side, a real link with that side's target.
      const links = cell
        .locator('a', { hasText: 'Projektportal' })
        .filter({ visible: true });
      await expect(links).toHaveCount(1);
      await expect(links).toHaveAttribute('href', url);
      const label = cell.locator('.plate-diff-inline-label');
      await expect(label).toContainText('Link:');
      await expect(label.locator(mark)).toHaveText(url);
      await expect(label.locator(mark)).toBeVisible();
      // The other version's target stays hidden on this side.
      await expect(label.locator(mark === 'del' ? 'ins' : 'del')).toBeHidden();
    }

    await openDiff(page, contentPath, 0, 1, 'unified');
    const unifiedLinks = page
      .locator('.plate-diff-unified a', { hasText: 'Projektportal' })
      .filter({ visible: true });
    await expect(unifiedLinks).toHaveCount(1);
    await expect(unifiedLinks).toHaveAttribute('href', NEW_URL);
    const label = page.locator('.plate-diff-unified .plate-diff-inline-label');
    await expect(label.locator('del')).toHaveText(OLD_URL);
    await expect(label.locator('ins')).toHaveText(NEW_URL);
    await expect(label.locator('del')).toBeVisible();
    await expect(label.locator('ins')).toBeVisible();
  });

  test('the first editor save of a page created by code shows only the real change', async ({
    page,
  }) => {
    // No blockWidth anywhere, a listStart of 1: what code, imports and
    // migrations store. The editor adds the defaults on its first save.
    const contentPath = await createPageWithValue(page, {
      contentId: 'stored-by-code',
      title: 'Stored by code',
      value: [
        { id: 'h-1', type: 'h2', children: [{ text: 'Agenda' }] },
        {
          id: 'a-1',
          type: 'p',
          indent: 1,
          listStyleType: 'decimal',
          listStart: 1,
          children: [{ text: 'Erster Punkt' }],
        },
        {
          id: 'a-2',
          type: 'p',
          indent: 1,
          listStyleType: 'decimal',
          listStart: 2,
          children: [{ text: 'Zweiter Punkt' }],
        },
        {
          id: 'c-1',
          type: 'callout',
          variant: 'info',
          icon: '💡',
          children: [{ text: 'Bitte pünktlich kommen.' }],
        },
        {
          id: 'p-1',
          type: 'p',
          align: 'start',
          children: [{ text: 'Nächstes Treffen am Dienstag.' }],
        },
      ],
    });
    const handle = await openInEditor(page, contentPath);
    await caretAtEndOf(page, handle, 'Nächstes Treffen');
    await page.keyboard.type(' Raum B2.104.');
    await savePage(page, contentPath);

    for (const view of ['unified', 'split'] as const) {
      await openDiff(page, contentPath, 0, 1, view);
      const diff = page.locator(`.plate-diff-${view}`);
      // Insertions show in the unified view and on the right of the split view.
      const newSide =
        view === 'split' ? diff.locator('.plate-diff-right') : diff;
      await expect(
        newSide.locator('ins', { hasText: 'Raum B2.104.' }).first(),
      ).toBeVisible();
      // No "Width: not set → Standard" boxes, no removed + added paragraph.
      await expect(diff.locator('.plate-diff-block')).toHaveCount(0);
      await expect(diff.locator('.plate-diff-label')).toHaveCount(0);
    }
  });

  test('metadata changes show as fields, the content is not repeated', async ({
    page,
  }) => {
    const { contentPath } = await createDiffPage(page);
    await patchContent(page, contentPath, {
      subjects: ['Protokoll', 'GreenCat'],
      changeNote: 'Schlagworte ergänzt',
    });
    await page.goto(`${contentPath}/diff?one=3&two=4&view=unified`, {
      waitUntil: 'networkidle',
    });
    const main = page.locator('main');
    await expect(main).toContainText('Tags');
    await expect(main).toContainText('Protokoll, GreenCat');
    await expect(page.locator('.plate-diff')).toHaveCount(0);
  });

  test('a page without a Plate document keeps the diff of Volto; dates that are not set read "not set"', async ({
    page,
  }) => {
    await createContent(page, {
      contentType: 'Document',
      contentId: 'normal-page',
      contentTitle: 'Normal page',
      transition: 'publish',
    });
    await patchContent(page, '/normal-page', {
      title: 'Normal page renamed',
      changeNote: 'Titel geändert',
    });
    await page.goto('/normal-page/diff?one=0&two=1&view=split', {
      waitUntil: 'networkidle',
    });
    await expect(page.locator('.plate-diff')).toHaveCount(0);
    const main = page.locator('main');
    await expect(main).toContainText('Title');
    await expect(main).toContainText('Normal page renamed');
    await expect(main).toContainText('not set');
    await expect(main).not.toContainText('1970');
  });

  test('a moved row shows in the diff, which has no sort buttons and no filter', async ({
    page,
  }) => {
    // Eight body rows: the view gets sort buttons and a filter.
    const rows = [
      ['Aufgabe', 'Zuständig', 'Status'],
      ['Lieferverzug Reaktormodul klären', 'Dr. Clara Beck', 'offen'],
      ['Protokoll KW 38 freigeben', 'Florian Meier', 'erledigt'],
      ['Referenzproben bestellen', 'Dr. Sophie Lehner', 'offen'],
      ['Zwischenbericht gliedern', 'Dr. Miriam Engelhardt', 'in Arbeit'],
      ['Messzeit am Synchrotron beantragen', 'Dr. Sophie Lehner', 'offen'],
      ['Datenmanagementplan aktualisieren', 'Florian Meier', 'in Arbeit'],
      ['Sicherheitsunterweisung planen', 'Dr. Clara Beck', 'erledigt'],
      ['Vereinbarung mit dem Industriepartner', 'Jonas Weber', 'offen'],
    ];
    const withIds = (table: EditorNode): EditorNode => ({
      ...table,
      id: 'open-items',
      children: table.children!.map((row) => ({
        ...row,
        id: `row-${nodeText(row.children![0])}`,
      })),
    });
    const title = 'Open items';
    const contentPath = await createPageWithValue(page, {
      contentId: 'moved-row',
      title,
      value: [withIds(tableNode(rows))],
    });
    // The last row moves to the top.
    const [header, ...body] = rows;
    await saveVersion(
      page,
      contentPath,
      title,
      [withIds(tableNode([header, body.pop()!, ...body]))],
      'Zeile verschoben',
    );

    // The view has the controls, the diff does not.
    await page.goto(contentPath, { waitUntil: 'networkidle' });
    await expect(
      page.locator('main button.block-table__sort').first(),
    ).toBeVisible();
    await expect(
      page.locator('main .block-table__filter').first(),
    ).toBeVisible();

    for (const view of ['split', 'unified'] as const) {
      await openDiff(page, contentPath, 0, 1, view);
      const diff = page.locator(`.plate-diff-${view}`);
      await expect(diff.locator('table').first()).toBeVisible();
      await expect(diff.locator('button.block-table__sort')).toHaveCount(0);
      await expect(diff.locator('.block-table__filter')).toHaveCount(0);
      await expect(diff.locator('th button')).toHaveCount(0);
      // The moved row: removed at the old place, inserted at the new one.
      await expect(
        diff
          .locator('tr.plate-diff-node-delete', {
            hasText: 'Vereinbarung mit dem Industriepartner',
          })
          .first(),
      ).toBeAttached();
      await expect(
        diff
          .locator('tr.plate-diff-node-insert', {
            hasText: 'Vereinbarung mit dem Industriepartner',
          })
          .first(),
      ).toBeAttached();
    }
  });

  test('a table edit renders as a diff without broken table markup', async ({
    page,
  }) => {
    const rows = [
      ['Arbeitspaket', 'Zuständig', 'Budget', 'Verbraucht', 'Rest', 'Status'],
      [
        'WP1 Koordination',
        'Engelhardt',
        '180.000',
        '92.400',
        '87.600',
        'im Plan',
      ],
      ['WP2 Synthese', 'Lehner', '420.000', '268.900', '151.100', 'im Plan'],
      ['WP3 Pilotanlage', 'Beck', '650.000', '401.300', '248.700', 'im Plan'],
      ['WP4 Analytik', 'Weber', '210.000', '120.500', '89.500', 'im Plan'],
      ['WP5 Transfer', 'Meier', '95.000', '31.000', '64.000', 'im Plan'],
    ];
    const title = 'Budget';
    const contentPath = await createPageWithValue(page, {
      contentId: 'table-edit',
      title,
      value: [tableNode(rows, { id: 'budget', blockWidth: 'medium' })],
    });
    // Change a cell, remove WP4, add a row.
    const edited = rows.map((row) => [...row]);
    edited[1][5] = 'verzögert';
    const [removed] = edited.splice(4, 1);
    edited.splice(5, 0, ['WP6 Evaluation', ...removed.slice(1)]);
    await saveVersion(
      page,
      contentPath,
      title,
      [tableNode(edited, { id: 'budget', blockWidth: 'medium' })],
      'Tabelle aktualisiert',
    );

    for (const view of ['split', 'unified'] as const) {
      await openDiff(page, contentPath, 0, 1, view);
      const diffTables = page.locator(`.plate-diff-${view} table`);
      await expect(diffTables.first()).toBeVisible();
      const newSide =
        view === 'split' ? '.plate-diff-right' : '.plate-diff-unified';
      await expect(
        page.locator(newSide).locator('ins', { hasText: 'verzögert' }).first(),
      ).toBeVisible();
      await expect(
        page.locator('tr.plate-diff-node-delete').first(),
      ).toBeAttached();
      await expect(
        page.locator('tr.plate-diff-node-insert').first(),
      ).toBeAttached();
      // Rows hold cells only: no diff wrapper element inside a table body.
      await expect(page.locator('tbody > div, tr > div')).toHaveCount(0);
    }
  });

  test('split view: each side draws a changed table with its own column widths, width and alignment', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 2600, height: 1000 });
    const cell = (type: string, text: string) => ({
      type,
      id: `cell-${text}`,
      children: [{ type: 'p', id: `p-${text}`, children: [{ text }] }],
    });
    const table = (props: Record<string, unknown>) => ({
      type: 'table',
      id: 'table-widths',
      children: [0, 1, 2].map((row) => ({
        type: 'tr',
        id: `row-${row}`,
        children: [0, 1, 2].map((col) =>
          cell(row ? 'td' : 'th', `${row}/${col}`),
        ),
      })),
      ...props,
    });
    const intro = { type: 'p', id: 'intro', children: [{ text: 'Intro' }] };
    const title = 'Diff column widths';
    const contentPath = await createPageWithValue(page, {
      contentId: 'diff-column-widths',
      title,
      value: [intro, table({ blockWidth: 'default' })],
    });
    const versions: Record<string, unknown>[] = [
      // A column border dragged: the column widths only.
      { blockWidth: 'default', colSizes: [424, 184, 305] },
      // The width: Text width → Medium.
      { blockWidth: 'medium', colSizes: [424, 184, 305] },
      // The alignment: left → centred.
      {
        blockWidth: 'medium',
        colSizes: [424, 184, 305],
        tableAlign: 'center',
      },
    ];
    for (const props of versions) {
      await saveVersion(
        page,
        contentPath,
        title,
        [intro, table(props)],
        JSON.stringify(props),
      );
    }
    const side = (name: 'left' | 'right') =>
      page.locator(`.plate-diff-split .plate-diff-${name} table`).last();
    const columnWidths = (sideTable: Locator) =>
      sideTable
        .locator('tr')
        .first()
        .locator('> th')
        .evaluateAll((cells) =>
          cells.map((item) => item.getBoundingClientRect().width),
        );

    await openDiff(page, contentPath, 0, 1, 'split');
    // The older side: no column widths, even columns.
    const left = await columnWidths(side('left'));
    const mean = left.reduce((sum, width) => sum + width, 0) / left.length;
    for (const width of left) expect(Math.abs(width - mean)).toBeLessThan(3);
    // The newer side: the stored widths, in proportion (a table on a step).
    const right = await columnWidths(side('right'));
    const total = right.reduce((sum, width) => sum + width, 0);
    [424, 184, 305].forEach((size, index) =>
      expect(Math.abs(right[index] / total - size / 913)).toBeLessThan(0.01),
    );

    await openDiff(page, contentPath, 1, 2, 'split');
    // Text width on the older side, Medium on the newer one. (Each side
    // of the split view is narrower than the text column, so both frames
    // are that wide: the step shows in the blocks' width classes.)
    const blockOf = (name: 'left' | 'right') =>
      side(name).locator(
        'xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " block-table ")][1]',
      );
    await expect(blockOf('left')).toHaveClass(/slate-blockWidth-default/);
    await expect(blockOf('right')).toHaveClass(/slate-blockWidth-medium/);
    expect(
      Math.round((await tableFrameOf(side('left')).boundingBox())!.width),
    ).toBeLessThanOrEqual(780);

    await openDiff(page, contentPath, 2, 3, 'split');
    // Left-aligned on the older side, centred on the newer one.
    await expect(blockOf('left')).not.toHaveClass(/block-table--centered/);
    await expect(blockOf('right')).toHaveClass(/block-table--centered/);
  });
});
