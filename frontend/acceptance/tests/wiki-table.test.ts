import type { Locator, Page } from '@playwright/test';
import { getEditorHandle } from '@platejs/playwright';

import {
  editable,
  getValue,
  insertWithSlashMenu,
  selectBlockText,
  type EditorNode,
} from '../fixtures/editor';
import {
  createNativeBlocksPage,
  getStoredValue,
  openInEditor,
  openInView,
  savePage,
} from '../fixtures/pages';
import {
  cellsOf,
  cellTexts,
  getTables,
  nodeCellTypes,
  numberedTable,
  openCellToolbar,
  paragraph,
  tableAt,
  tableNode,
} from '../fixtures/tables';
import { login } from './login';
import { expect, test } from './test';

// What volto-plate adds to the tables of @plone/plate: the look of wiki tables
// next to Volto's styles, the insert commands, Volto's panels and the
// translations. The table features themselves are tested in @plone/plate.

test.describe.configure({ timeout: 30_000 });

const openWith = async (page: Page, ...extra: EditorNode[]) => {
  const path = await createNativeBlocksPage(page, [], { extra });
  return { path, editorHandle: await openInEditor(page, path) };
};

const useGerman = (page: Page) =>
  page.context().addCookies([
    {
      name: 'I18N_LANGUAGE',
      value: 'de',
      url: process.env.FRONTEND_URL || 'http://localhost:3000',
    },
  ]);

const budget = (props = {}) =>
  tableNode(
    [
      ['Work package', 'Budget', 'Lead'],
      ['Coordination', '1.200', 'Miriam'],
      ['Synthesis', '300', 'Sophie'],
      ['Report', '50', 'Jonas'],
    ],
    props,
  );

test.beforeEach(async ({ page }) => {
  await login(page);
});

test.describe('inserting a table', () => {
  const expectInserted = async (page: Page) => {
    const [table, ...others] = await getTables(page);
    expect(others).toEqual([]);
    expect(nodeCellTypes(table)).toEqual([
      ['th', 'th', 'th'],
      ['td', 'td', 'td'],
      ['td', 'td', 'td'],
    ]);
  };

  test('the slash menu inserts 3 x 3 cells with a header row', async ({
    page,
  }) => {
    const { editorHandle } = await openWith(page, paragraph(''));
    await insertWithSlashMenu(page, editorHandle, 1, 'Table');
    await expect(tableAt(page)).toBeVisible();
    await expectInserted(page);
  });

  test('the floating toolbar inserts the same table', async ({ page }) => {
    const { editorHandle } = await openWith(page, paragraph('Some words'));
    await selectBlockText(page, editorHandle, 1, 'Some');
    await page
      .getByLabel('Editor toolbar')
      .getByLabel('Insert table', { exact: true })
      .click();
    await expect(tableAt(page)).toBeVisible();
    await expectInserted(page);
  });
});

test.describe('the look of a table', () => {
  const GRID = 'rgb(223, 225, 230)';
  const HEADER = 'rgb(244, 245, 247)';

  const styleOf = (cell: Locator) =>
    cell.evaluate((element) => {
      const content = element.querySelector('.block-table__cell-content')!;
      const border = getComputedStyle(element, '::before');
      const style = getComputedStyle(element);
      return {
        background: style.backgroundColor,
        border: `${border.borderRightWidth} ${border.borderRightColor}`,
        fontWeight: style.fontWeight,
        // `em`: the same padding at every text size.
        padding:
          parseFloat(getComputedStyle(content).paddingLeft) /
          parseFloat(style.fontSize),
        verticalAlign: style.verticalAlign,
      };
    });

  const expectLook = async (page: Page) => {
    const table = tableAt(page);
    await expect(table).toBeVisible();

    const header = { background: HEADER, fontWeight: '600' };
    expect(await styleOf(cellsOf(table, 0).first())).toMatchObject(header);
    expect(await styleOf(cellsOf(table, 4).first())).toMatchObject(header);

    const cell = cellsOf(table, 1).nth(1);
    await page.mouse.move(0, 0);
    const style = await styleOf(cell);
    expect(style).toMatchObject({
      background: 'rgba(0, 0, 0, 0)',
      border: `1px ${GRID}`,
      verticalAlign: 'top',
    });
    expect(style.padding).toBeCloseTo(0.65);

    await cell.hover();
    await expect
      .poll(async () => (await styleOf(cell)).background)
      .toBe('rgb(248, 249, 250)');

    // One line of text and its padding: none of the space that the theme puts
    // under the blocks of a page.
    expect((await cell.boundingBox())!.height).toBeLessThan(45);
  };

  test('is the same in the editor and in the view', async ({ page }) => {
    const { path } = await openWith(
      page,
      budget({ footer: ['Total', '1.550', ''] }),
      paragraph('After'),
    );
    await expectLook(page);
    await openInView(page, path);
    await expectLook(page);
  });

  test('keeps the color of a cell', async ({ page }) => {
    const table = budget();
    table.children![0].children![0].background = '#ff0000';
    table.children![1].children![0].background = '#00ff00';
    const { path } = await openWith(page, table);
    for (const open of [null, () => openInView(page, path)]) {
      await open?.();
      const header = cellsOf(tableAt(page), 0).first();
      const cell = cellsOf(tableAt(page), 1).first();
      await cell.hover();
      await expect(header).toHaveCSS('background-color', 'rgb(255, 0, 0)');
      await expect(cell).toHaveCSS('background-color', 'rgb(0, 255, 0)');
    }
  });
});

test.describe('the view next to the styles of Volto', () => {
  const openRows = async (page: Page) => {
    const path = await createNativeBlocksPage(page, [], {
      extra: [
        tableNode([
          ['Name', 'Number'],
          ...Array.from({ length: 7 }, (_, i) => [`Row ${i}`, `${i}`]),
        ]),
      ],
    });
    await openInView(page, path);
  };

  test('the filter field has the font of the page, its colors and room below', async ({
    page,
  }) => {
    await openRows(page);
    const field = page.getByRole('searchbox', { name: 'Filter table' });
    const font = await tableAt(page).evaluate(
      (element) => getComputedStyle(element).fontFamily,
    );
    await expect(field).toHaveCSS('font-family', font);
    // Near black on white, like every field of @plone/components.
    await expect(field).toHaveCSS('color', 'rgb(2, 6, 23)');
    await expect(field).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    const { y, height } = (await field.boundingBox())!;
    const table = (await tableAt(page).boundingBox())!;
    expect(table.y - y - height).toBeGreaterThan(5);
  });

  test('a printed table fits the page', async ({ page }) => {
    const path = await createNativeBlocksPage(page, [], {
      extra: [
        numberedTable(3, 8, { tableWidth: 1800, colSizes: Array(8).fill(225) }),
      ],
    });
    await page.emulateMedia({ media: 'print' });
    await page.setViewportSize({ width: 800, height: 1000 });
    await openInView(page, path);
    const { x, width } = (await tableAt(page).boundingBox())!;
    expect(x + width).toBeLessThanOrEqual(800);
    await expect(tableAt(page)).toHaveCSS('table-layout', 'auto');
  });
});

test.describe('the width of a table', () => {
  const VIEW_MARGIN = 10;

  /** The table and the text column, in pixels from the left of the block. */
  const measure = (page: Page, index = 0) =>
    tableAt(page, index).evaluate((table) => {
      const block = table.closest('.block-table')!.getBoundingClientRect();
      const box = table.getBoundingClientRect();
      const text = Array.from(
        document.querySelectorAll('.typeset .slate-p > .block-inner-container'),
      )
        .find((element) => !element.closest('table'))!
        .getBoundingClientRect();
      return {
        left: Math.round(box.left - text.left),
        right: Math.round(block.right - box.right),
        width: Math.round(box.width),
        textWidth: Math.round(text.width),
        pageScrolls:
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      };
    });

  test('the steps start at the text column, next to Volto styles', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 2600, height: 1000 });
    const steps = ['default', 'medium', 'layout', 'full'];
    const path = await createNativeBlocksPage(page, [], {
      extra: [
        paragraph('Text'),
        ...steps.map((blockWidth) => numberedTable(2, 3, { blockWidth })),
      ],
    });
    await openInView(page, path);
    const widths = [];
    for (const index of steps.keys()) {
      const { left, width, pageScrolls } = await measure(page, index);
      expect(left).toBe(0);
      expect(pageScrolls).toBe(false);
      widths.push(width);
    }
    const { textWidth, right } = await measure(page, 3);
    expect(widths.slice(0, 3)).toEqual([textWidth, 1040, 1440]);
    expect(widths[3]).toBeGreaterThan(1440);
    expect(right).toBe(VIEW_MARGIN);
  });

  test('a centered table is centered on the page', async ({ page }) => {
    await page.setViewportSize({ width: 2600, height: 1000 });
    const path = await createNativeBlocksPage(page, [], {
      extra: [
        paragraph('Text'),
        numberedTable(2, 3, { blockWidth: 'medium', tableAlign: 'center' }),
      ],
    });
    await openInView(page, path);
    const { left, width, textWidth } = await measure(page);
    expect(width).toBe(1040);
    expect(left).toBe(-(width - textWidth) / 2);
  });

  test('the menu sets a step, which is stored', async ({ page }) => {
    const { path } = await openWith(page, numberedTable(2, 3));
    const toolbar = await openCellToolbar(page, '1/1');
    await toolbar.getByRole('button', { name: 'Width: Text width' }).click();
    await expect(page.getByRole('menuitemradio')).toHaveText([
      'Text width',
      'Medium',
      'Wide',
      'Full width',
    ]);
    await page.getByRole('menuitemradio', { name: 'Wide' }).click();
    await savePage(page, path);
    expect((await getStoredValue(page, path))[1]).toMatchObject({
      type: 'table',
      blockWidth: 'layout',
    });
  });

  test('a comment in a cell does not move the table', async ({ page }) => {
    const table = numberedTable(2, 3, { blockWidth: 'medium' });
    table.children![1].children![0].children![0].children = [
      { text: '1/0', comment: true, comment_one: true },
    ];
    const contentPath = await createNativeBlocksPage(page, [], {
      extra: [paragraph('Text'), numberedTable(2, 3, { blockWidth: 'medium' })],
    });
    const commentedPath = await createNativeBlocksPage(page, [], {
      extra: [paragraph('Text'), table],
      region: {
        discussions: {
          one: {
            id: 'one',
            comments: [
              {
                id: 'comment-one',
                contentRich: [{ type: 'p', children: [{ text: 'A comment' }] }],
                createdAt: '2026-01-01T10:00:00.000Z',
                discussionId: 'one',
                isEdited: false,
                userId: 'admin',
              },
            ],
            createdAt: '2026-01-01T10:00:00.000Z',
            isResolved: false,
            userId: 'admin',
          },
        },
      },
    });
    await page.setViewportSize({ width: 2200, height: 1000 });
    await openInView(page, contentPath);
    const expected = await measure(page);
    await openInView(page, commentedPath);
    await expect(
      page.locator('.slate-table button:not(.block-inner-container *)', {
        hasText: '1',
      }),
    ).toBeVisible();
    expect(await measure(page)).toEqual(expected);

    // Nor in the editor.
    await openInEditor(page, contentPath);
    const expectedInEditor = await measure(page);
    await openInEditor(page, commentedPath);
    await expect(
      page.locator('.slate-table button:not(.block-inner-container *)', {
        hasText: '1',
      }),
    ).toBeVisible();
    expect(await measure(page)).toEqual(expectedInEditor);
  });
});

test('the cell toolbar keeps clear of the panels of Volto', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openWith(page, paragraph('Text'), numberedTable(3, 8));

  const isClear = () =>
    page.evaluate(() => {
      const box = (selector: string) =>
        document.querySelector(selector)?.getBoundingClientRect();
      const toolbar = box('.block-table__toolbar');
      if (!toolbar) return false;
      const left = Math.max(
        box('#toolbar .toolbar')?.right ?? 0,
        box('.navigation-tree-panel')?.right ?? 0,
      );
      const right =
        box('#sidebar .sidebar-container')?.left ?? window.innerWidth;
      return toolbar.left >= left && toolbar.right <= right;
    });
  const sidebarLeft = () =>
    page
      .locator('#sidebar .sidebar-container')
      .evaluate((element) => element.getBoundingClientRect().left);
  const toggle = page.locator('#sidebar button.trigger');

  await toggle.click();
  await expect.poll(sidebarLeft).toBeGreaterThan(1200);
  await openCellToolbar(page, '1/1');
  await expect.poll(isClear).toBe(true);

  // The sidebar opens over the page while the toolbar is open.
  await toggle.click();
  await expect.poll(sidebarLeft).toBeLessThan(1000);
  await expect.poll(isClear).toBe(true);
});

test.describe('moving rows and blocks', () => {
  const openTwoBlocks = async (page: Page) => {
    await openWith(page, paragraph('Text'), budget());
    return tableAt(page);
  };
  const blockHandleOf = (table: Locator) =>
    table
      .locator(
        'xpath=ancestor::*[contains(@class, "slate-blockWrapper")][1]/..',
      )
      .locator('button[data-plate-prevent-deselect]')
      .first();
  const blockTypes = async (page: Page) =>
    (await getValue(page, await getEditorHandle(page, editable(page))))
      .map((node) => node.type)
      .slice(0, 3);
  const names = async (page: Page) =>
    (await cellTexts(tableAt(page))).map(([name]) => name);

  test('the handle of the block and the grips of the table are apart', async ({
    page,
  }) => {
    const table = await openTwoBlocks(page);
    await cellsOf(table, 1).first().hover();
    const grip = table.locator('.block-table__row-grip').first();
    await expect(grip).toBeVisible();
    const handle = blockHandleOf(table);
    await expect(handle).toBeVisible();

    const gripBox = (await grip.boundingBox())!;
    const handleBox = (await handle.boundingBox())!;
    const cellBox = (await cellsOf(table, 1).first().boundingBox())!;
    expect(gripBox.x + gripBox.width).toBeLessThanOrEqual(cellBox.x);
    const overlaps =
      gripBox.x < handleBox.x + handleBox.width &&
      handleBox.x < gripBox.x + gripBox.width &&
      gripBox.y < handleBox.y + handleBox.height &&
      handleBox.y < gripBox.y + gripBox.height;
    expect(overlaps).toBe(false);
  });

  test('a row grip moves the row, not the block', async ({ page }) => {
    const table = await openTwoBlocks(page);
    const row = table.locator('tr').nth(3);
    await row.hover();
    await row
      .locator('.block-table__row-grip')
      .dragTo(table.locator('tr').nth(1), {
        sourcePosition: { x: 3, y: 5 },
        targetPosition: { x: 60, y: 8 },
      });
    await expect
      .poll(() => names(page))
      .toEqual(['Work package', 'Report', 'Coordination', 'Synthesis']);
    await expect(editable(page).locator('.slate-p').first()).toHaveText('Text');
  });

  test('the handle of the block moves the whole table', async ({ page }) => {
    const table = await openTwoBlocks(page);
    await cellsOf(table, 0).nth(1).hover();
    const text = editable(page).locator('.slate-p > .block-inner-container');
    await blockHandleOf(table).dragTo(text.first(), {
      targetPosition: { x: 10, y: 4 },
    });
    await expect.poll(() => blockTypes(page)).toEqual(['title', 'table', 'p']);
    expect(await names(page)).toEqual([
      'Work package',
      'Coordination',
      'Synthesis',
      'Report',
    ]);
  });
});

test.describe('in German', () => {
  test('the controls of the editor are translated', async ({ page }) => {
    await useGerman(page);
    const { editorHandle } = await openWith(
      page,
      paragraph('Text'),
      budget({ footer: ['Summe', '', ''] }),
    );
    await selectBlockText(page, editorHandle, 1, 'Text');
    await expect(
      page.getByLabel('Tabelle einfügen', { exact: true }),
    ).toBeVisible();

    const toolbar = await openCellToolbar(page, 'Summe');
    for (const name of [
      'Kopfzeile',
      'Fußzeile',
      'Zeile löschen',
      'Breite: Lesespalte',
      'Tabelle zentrieren',
    ]) {
      await expect(toolbar.getByLabel(name, { exact: true })).toBeVisible();
    }
    await toolbar.getByLabel('Berechnung', { exact: true }).click();
    await expect(page.getByRole('menuitemradio')).toHaveText([
      'Keine',
      'Summe',
      'Durchschnitt',
      'Minimum',
      'Maximum',
      'Anzahl',
    ]);
  });

  test('the controls of the view are translated', async ({ page }) => {
    await useGerman(page);
    const rows = ['Zebra', 'Äpfel', 'Birne', 'Ofen', 'Öl', 'Pflaume'];
    const path = await createNativeBlocksPage(page, [], {
      extra: [tableNode([['Wort'], ...rows.map((word) => [word])])],
    });
    await openInView(page, path);
    await page.getByRole('button', { name: 'Nach Wort sortieren' }).click();
    await expect
      .poll(async () => (await cellTexts(tableAt(page))).flat())
      .toEqual(['Wort', 'Äpfel', 'Birne', 'Ofen', 'Öl', 'Pflaume', 'Zebra']);

    await page.getByRole('searchbox', { name: 'Tabelle filtern' }).fill('pfl');
    await expect(page.getByText('1 von 6 Zeilen')).toBeVisible();
    await page.getByRole('button', { name: 'Filter löschen' }).click();
    await expect(cellsOf(tableAt(page), 6)).toBeVisible();
  });
});
