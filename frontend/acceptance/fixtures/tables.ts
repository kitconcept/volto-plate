import { expect, type Locator, type Page } from '@playwright/test';
import { getEditorHandle } from '@platejs/playwright';

import { editable, getValue, nodeText, type EditorNode } from './editor';

export const paragraph = (text: string): EditorNode => ({
  type: 'p',
  children: [{ text }],
});

const row = (type: 'td' | 'th', texts: string[], props = {}): EditorNode => ({
  type: 'tr',
  ...props,
  children: texts.map((text) => ({ type, children: [paragraph(text)] })),
});

/** A table with a header row; `footer` adds a footer row. */
export const tableNode = (
  [header, ...body]: string[][],
  { footer, ...props }: { footer?: string[]; [key: string]: unknown } = {},
): EditorNode => ({
  type: 'table',
  ...props,
  children: [
    row('th', header),
    ...body.map((texts) => row('td', texts)),
    ...(footer ? [row('td', footer, { footer: true })] : []),
  ],
});

/** A table of `rows` x `columns` cells: `0/0`, `0/1`, … */
export const numberedTable = (
  rows: number,
  columns: number,
  props: Record<string, unknown> = {},
) =>
  tableNode(
    Array.from({ length: rows }, (_, r) =>
      Array.from({ length: columns }, (_, c) => `${r}/${c}`),
    ),
    props,
  );

/** The top-level table nodes of the editor. */
export async function getTables(page: Page) {
  const value = await getValue(
    page,
    await getEditorHandle(page, editable(page)),
  );
  return value.filter((node) => node.type === 'table');
}

/** The texts of a table node's cells, row by row. */
export const nodeTexts = (table: EditorNode) =>
  (table.children ?? []).map((r) => (r.children ?? []).map(nodeText));

/** The types of a table node's cells, row by row. */
export const nodeCellTypes = (table: EditorNode) =>
  (table.children ?? []).map((r) => (r.children ?? []).map((c) => c.type));

/** Table `index` of the open page, in the editor or in the view. */
export const tableAt = (page: Page, index = 0) =>
  page.locator('table.block-table__table').nth(index);

/**
 * The cells of row `index`, without the editor's cell for the row grip.
 */
export const cellsOf = (table: Locator, index: number) =>
  table
    .locator('tr')
    .nth(index)
    .locator('> th, > td:not(.block-table__gutter)');

/** The texts of the rendered cells, row by row. */
export const cellTexts = (table: Locator) =>
  table
    .locator('tr')
    .evaluateAll((rows) =>
      rows.map((r) =>
        Array.from(
          r.querySelectorAll(
            ':scope > th, :scope > td:not(.block-table__gutter)',
          ),
        ).map((cell) => cell.textContent?.trim() ?? ''),
      ),
    );

/** Clicks in the cell with `text` and returns the toolbar of its table. */
export async function openCellToolbar(page: Page, text: string) {
  await editable(page).getByText(text, { exact: true }).click();
  const toolbar = page.locator('.block-table__toolbar');
  await expect(toolbar).toBeVisible();
  return toolbar;
}
