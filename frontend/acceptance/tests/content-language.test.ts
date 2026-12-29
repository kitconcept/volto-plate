/**
 * What a table calculates, writes and sorts follows the language of the
 * page, or the default language of the site for a page without one. It never
 * follows the language of the interface.
 *
 * These tests take pages without a language, where the interface is the
 * visitor's choice and the content language the default of the site. For a
 * page with a language Volto shows the interface in that language when it is
 * one of its supported languages, which is the case in the third test.
 */
import type { Page } from '@playwright/test';
import { setSelection } from '@platejs/playwright';

import { createCsvFile, patchContent } from '../fixtures/csv';
import type { EditorNode } from '../fixtures/editor';
import {
  setPageLanguage,
  setSiteLanguage,
  useInterfaceLanguage,
} from '../fixtures/language';
import {
  createNativeBlocksPage,
  getStoredContent,
  openInEditor,
  openInView,
  savePage,
} from '../fixtures/pages';
import { cellsOf, cellTexts, tableAt, tableNode } from '../fixtures/tables';
import { login } from './login';
import { expect, test } from './test';

test.describe.configure({ timeout: 30_000 });

test.beforeEach(async ({ page }) => {
  await login(page);
});

const GERMAN = ['1.200,50', '300', '50,5'];
const ENGLISH = ['1,200.50', '300', '50.5'];

/**
 * A table with a footer row whose cells are empty. The budget of the last
 * work package is no number; what is spent is a number in every row.
 */
const budget = (amounts: string[]) =>
  tableNode(
    [
      ['Work package', 'Budget', 'Spent'],
      ...amounts.map((amount, index) => [
        `WP${index + 1}`,
        index === amounts.length - 1 ? 'n/a' : amount,
        amount,
      ]),
    ],
    { footer: ['Total', '', ''] },
  );

/** Creates a page with the table; `language` is the page's own, if any. */
async function createBudgetPage(
  page: Page,
  amounts: string[],
  language?: string,
) {
  const path = await createNativeBlocksPage(page, [], {
    extra: [budget(amounts)],
  });
  if (language) await setPageLanguage(page, path, language);
  return path;
}

/**
 * Opens the editor, puts the caret into the footer cell of the budget column
 * and picks the calculation. The table is block 1, after the title.
 */
async function calculate(
  page: Page,
  path: string,
  names: { menu: string; sum: string },
) {
  const editorHandle = await openInEditor(page, path);
  const footerRow = 4;
  await setSelection(page, editorHandle, {
    path: [1, footerRow, 1, 0, 0],
    offset: 0,
  });
  const toolbar = page.locator('.block-table__toolbar');
  await toolbar.getByLabel(names.menu, { exact: true }).click();
  await page
    .getByRole('menuitemradio', { name: names.sum, exact: true })
    .click();
  return cellsOf(tableAt(page), footerRow).nth(1);
}

/** What is spent, row by row, as the table shows it. */
const spent = async (page: Page) =>
  (await cellTexts(tableAt(page))).slice(1, 4).map((row) => row[2]);

const EN = { menu: 'Calculation', sum: 'Sum', sort: 'Sort by Spent' };
const DE = { menu: 'Berechnung', sum: 'Summe', sort: 'Nach Spent sortieren' };

test('a German page calculates and sorts the German way in an English interface', async ({
  page,
}) => {
  await setSiteLanguage(page, 'de');
  await useInterfaceLanguage(page, 'en');
  const path = await createBudgetPage(page, GERMAN);

  const result = await calculate(page, path, EN);
  await expect(result).toHaveText('1.500,50 (1 übersprungen)');

  await savePage(page, path);
  await expect(cellsOf(tableAt(page), 4).nth(1)).toHaveText(
    '1.500,50 (1 übersprungen)',
  );
  await page.getByRole('button', { name: EN.sort }).click();
  await expect.poll(() => spent(page)).toEqual(['50,5', '300', '1.200,50']);
});

test('an English page calculates and sorts the English way in a German interface', async ({
  page,
}) => {
  await setSiteLanguage(page, 'en', ['de']);
  await useInterfaceLanguage(page, 'de');
  const path = await createBudgetPage(page, ENGLISH);

  const result = await calculate(page, path, DE);
  await expect(result).toHaveText('1,500.50 (1 skipped)');

  await savePage(page, path);
  await expect(cellsOf(tableAt(page), 4).nth(1)).toHaveText(
    '1,500.50 (1 skipped)',
  );
  await page.getByRole('button', { name: DE.sort }).click();
  await expect.poll(() => spent(page)).toEqual(['50.5', '300', '1,200.50']);
});

test('the language of a page counts before the default language of the site', async ({
  page,
}) => {
  await setSiteLanguage(page, 'en', ['de']);
  const path = await createBudgetPage(page, GERMAN, 'de');

  // Volto shows the interface in the language of this page: German is one
  // of its supported languages.
  const result = await calculate(page, path, DE);
  await expect(result).toHaveText('1.500,50 (1 übersprungen)');
});

test('a page in the language of a region gets the texts of the language', async ({
  page,
}) => {
  // The site has no texts for `de-at`, but for `de`. Numbers follow the
  // notation of the region, which groups with a space and not with a point.
  await setSiteLanguage(page, 'de-at');
  await useInterfaceLanguage(page, 'en');
  const path = await createBudgetPage(page, ['300', '50,5', '1']);

  const result = await calculate(page, path, EN);
  await expect(result).toHaveText('350,5 (1 übersprungen)');
});

test('a CSV table sorts its numbers in the language of its page', async ({
  page,
}) => {
  await setSiteLanguage(page, 'de');
  await useInterfaceLanguage(page, 'en');
  const path = await createNativeBlocksPage(page, [], { extra: [] });
  const file = await createCsvFile(
    page,
    path.replace(/\/[^/]+$/, ''),
    `Work package;Spent\n${GERMAN.map((amount, index) => `WP${index + 1};${amount}`).join('\n')}\n`,
  );
  const { blocks } = await getStoredContent(page, path);
  const csvBlock: EditorNode = {
    type: 'ploneBlock',
    '@type': 'csvtable',
    url: file,
    children: [{ text: '' }],
  };
  await patchContent(page, path, {
    blocks: {
      ...blocks,
      main: {
        ...blocks.main,
        value: [...(blocks.main.value as EditorNode[]), csvBlock],
      },
    },
  });

  await openInView(page, path);
  await page.getByRole('button', { name: EN.sort }).click();
  await expect
    .poll(async () =>
      (await cellTexts(tableAt(page))).slice(1).map(([, amount]) => amount),
    )
    .toEqual(['50,5', '300', '1.200,50']);
});
