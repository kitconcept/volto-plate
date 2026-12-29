import type { Page } from '@playwright/test';
import { setSelection } from '@platejs/playwright';

import {
  apiConfig,
  codeEditorHtml,
  createCsvFile,
  CSV_FILE,
  CSV_TEXT,
  fileField,
  MARKDOWN_TABLE,
  PDF_FILE,
  patchContent,
} from '../fixtures/csv';
import {
  getValue,
  insertWithSlashMenu,
  nodeText,
  pasteData,
  type EditorNode,
} from '../fixtures/editor';
import {
  createNativeBlocksPage,
  getStoredContent,
  openInEditor,
  openInView,
  savePage,
} from '../fixtures/pages';
import {
  cellTexts,
  getTables,
  nodeCellTypes,
  nodeTexts,
  paragraph,
  tableAt,
} from '../fixtures/tables';
import { login } from './login';
import { expect, test } from './test';

test.describe.configure({ timeout: 30_000 });

test.beforeEach(async ({ page }) => {
  await login(page);
});

test.describe('pasting CSV', () => {
  const pasteInEmptyPage = async (page: Page, data: Record<string, string>) => {
    const path = await createNativeBlocksPage(page, [], {
      title: 'Paste',
      extra: [paragraph('')],
    });
    const editorHandle = await openInEditor(page, path);
    await setSelection(page, editorHandle, { path: [1, 0], offset: 0 });
    await pasteData(page, editorHandle, data);
    return { path, editorHandle };
  };

  const CSV_ROWS = [
    ['Work package', 'Budget', 'Lead'],
    ['Coordination', '120000', 'Beck, Clara'],
    ['Synthesis', '250000', 'Miriam Vogt'],
    ['Measurement', '80000', 'Sophie Lang'],
  ];

  test('makes a table with a header row, which shows in the view', async ({
    page,
  }) => {
    const { path } = await pasteInEmptyPage(page, { 'text/plain': CSV_TEXT });
    const [table] = await getTables(page);
    expect(nodeTexts(table)).toEqual(CSV_ROWS);
    expect(nodeCellTypes(table).slice(0, 2)).toEqual([
      ['th', 'th', 'th'],
      ['td', 'td', 'td'],
    ]);

    await savePage(page, path);
    await expect.poll(() => cellTexts(tableAt(page))).toEqual(CSV_ROWS);
  });

  test('takes the text of a code editor, also for Markdown', async ({
    page,
  }) => {
    await pasteInEmptyPage(page, {
      'text/html': codeEditorHtml(CSV_TEXT),
      'text/plain': CSV_TEXT,
    });
    expect(nodeTexts((await getTables(page))[0])).toEqual(CSV_ROWS);

    await pasteInEmptyPage(page, {
      'text/html': codeEditorHtml(MARKDOWN_TABLE),
      'text/plain': MARKDOWN_TABLE,
    });
    const [table] = await getTables(page);
    expect(nodeTexts(table)).toEqual([
      ['A', 'B'],
      ['one', 'two'],
    ]);
    expect(JSON.stringify(table)).toContain('"bold":true');
  });

  test('leaves prose with commas and formatted text alone', async ({
    page,
  }) => {
    const prose = ['Hello, World', 'Good day, Miriam', 'Bye, Sophie'];
    const { editorHandle } = await pasteInEmptyPage(page, {
      'text/plain': prose.join('\n'),
    });
    const value = await getValue(page, editorHandle);
    expect(value.map(nodeText)).toEqual(['Paste', ...prose]);

    await pasteInEmptyPage(page, {
      'text/html': '<p>One <strong>bold</strong>; two<br>three; four</p>',
      'text/plain': 'One bold; two\nthree; four',
    });
    expect(await getTables(page)).toEqual([]);
  });

  test('a table with many columns is wide', async ({ page }) => {
    const csv = [0, 1]
      .map((r) => Array.from({ length: 8 }, (_, c) => `${r}-${c}`).join(';'))
      .join('\n');
    await pasteInEmptyPage(page, { 'text/plain': csv });
    expect((await getTables(page))[0].blockWidth).toBe('layout');
  });
});

test.describe('the CSV table block', () => {
  const csvBlock = (url?: string): EditorNode => ({
    type: 'ploneBlock',
    '@type': 'csvtable',
    ...(url && { url }),
    children: [{ text: '' }],
  });

  const containerOf = (path: string) => path.replace(/\/[^/]+$/, '');

  /**
   * A page with a CSV table block for a file in the same workspace. The page
   * is changed after the file exists, as when the editor saves it: the backend
   * then keeps the address as a `resolveuid` link.
   */
  const createCsvPage = async (
    page: Page,
    blockUrl = (url: string) => url,
    text?: string | Buffer,
    upload?: ReturnType<typeof fileField>,
  ) => {
    const path = await createNativeBlocksPage(page, [], {
      extra: [paragraph('Before')],
    });
    const file = await createCsvFile(page, containerOf(path), text, upload);
    const { blocks } = await getStoredContent(page, path);
    const value = blocks.main.value as EditorNode[];
    await patchContent(page, path, {
      blocks: {
        ...blocks,
        main: { ...blocks.main, value: [...value, csvBlock(blockUrl(file))] },
      },
    });
    return { path, file };
  };

  const rows = (page: Page) => tableAt(page).locator('tr');

  test('shows the file, sorted and filtered like a table', async ({ page }) => {
    const { path, file } = await createCsvPage(page);
    await openInView(page, path);
    await expect(rows(page)).toHaveCount(7);
    expect((await cellTexts(tableAt(page))).slice(0, 2)).toEqual([
      ['Work package', 'Budget', 'Lead'],
      ['WP1', '120000', 'Beck, Clara'],
    ]);

    await page.getByRole('button', { name: 'Sort by Budget' }).click();
    await expect
      .poll(async () => (await cellTexts(tableAt(page))).map(([, b]) => b))
      .toEqual([
        'Budget',
        '30000',
        '45000',
        '80000',
        '95000',
        '120000',
        '250000',
      ]);
    await page.getByRole('searchbox').fill('miriam');
    await expect(rows(page)).toHaveCount(3);

    // The file is read again with every visit.
    await patchContent(page, file, {
      file: fileField('Name;City\nMia;Bonn\n'),
    });
    await openInView(page, path);
    await expect(rows(page)).toHaveCount(2);
  });

  test('shows the umlauts of a file in Windows encoding', async ({ page }) => {
    // As a spreadsheet program on Windows saves a CSV file.
    const { path } = await createCsvPage(
      page,
      undefined,
      Buffer.from('Name;Ort\r\nJürgen Weiß;Köln\r\n', 'latin1'),
    );
    await openInView(page, path);
    await expect(rows(page)).toHaveCount(2);
    expect(await cellTexts(tableAt(page))).toEqual([
      ['Name', 'Ort'],
      ['Jürgen Weiß', 'Köln'],
    ]);
  });

  test('shows the "Unicode text" export of a spreadsheet program', async ({
    page,
  }) => {
    // UTF-16 with a byte order mark, separated by tabs.
    const { path } = await createCsvPage(
      page,
      undefined,
      undefined,
      fileField(
        Buffer.from('\ufeffName\tOrt\r\nJürgen Weiß\tKöln\r\n', 'utf16le'),
        'data.txt',
        'text/plain',
      ),
    );
    await openInView(page, path);
    await expect(rows(page)).toHaveCount(2);
    expect(await cellTexts(tableAt(page))).toEqual([
      ['Name', 'Ort'],
      ['Jürgen Weiß', 'Köln'],
    ]);
  });

  test('says that a PDF is not a CSV file', async ({ page }) => {
    const { path } = await createCsvPage(
      page,
      undefined,
      undefined,
      fileField(PDF_FILE, 'report.pdf', 'application/pdf'),
    );
    await openInView(page, path);
    await expect(page.getByText('The file is not a CSV file.')).toBeVisible();
    await expect(page.locator('main table')).toHaveCount(0);
  });

  test('shows a CSV file that was uploaded as a spreadsheet', async ({
    page,
  }) => {
    // As a browser on Windows with a spreadsheet program names the type.
    const { path } = await createCsvPage(
      page,
      undefined,
      undefined,
      fileField(CSV_FILE, 'data.csv', 'application/vnd.ms-excel'),
    );
    await openInView(page, path);
    await expect(rows(page)).toHaveCount(7);
  });

  test('shows nothing in the view while no file is chosen', async ({
    page,
  }) => {
    const path = await createNativeBlocksPage(page, [], {
      extra: [paragraph('Before'), csvBlock(), paragraph('After')],
    });
    // What the server sends, and the page in the browser.
    const html = await (await page.request.get(path)).text();
    expect(html).toContain('After');
    expect(html).not.toContain('csv-table-message');

    const content = await openInView(page, path);
    await expect(content.getByText('After')).toBeVisible();
    await expect(content.getByText(/CSV file/)).toHaveCount(0);
    await expect(page.locator('.csv-table-message')).toHaveCount(0);

    // The editor still gets the hint.
    await page.goto(`${path}/edit`, { waitUntil: 'networkidle' });
    await expect(
      page.getByText('Choose a CSV file in the sidebar.'),
    ).toBeVisible();
  });

  test('downloads the file once for a view', async ({ page }) => {
    const { path, file } = await createCsvPage(page);
    const downloads: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/@@download/')) downloads.push(request.url());
    });
    await openInView(page, path);
    await expect(rows(page)).toHaveCount(7);
    await page.waitForLoadState('networkidle');
    expect(downloads.map((url) => new URL(url).pathname)).toEqual([
      `${file}/@@download/file`,
    ]);

    // Also in the editor.
    downloads.length = 0;
    await page.goto(`${path}/edit`, { waitUntil: 'networkidle' });
    await expect(rows(page)).toHaveCount(7);
    expect(downloads).toHaveLength(1);
  });

  test('has no space under the table', async ({ page }) => {
    const { path } = await createCsvPage(page);
    await openInView(page, path);
    await expect(rows(page)).toHaveCount(7);
    const space = await page
      .locator('.csv-table')
      .evaluate(
        (element) =>
          element.getBoundingClientRect().bottom -
          element.querySelector('table')!.getBoundingClientRect().bottom,
      );
    expect(space).toBeLessThan(40);
  });

  test('is inserted from the slash menu and set in the sidebar', async ({
    page,
  }) => {
    const path = await createNativeBlocksPage(page, [], {
      extra: [paragraph('')],
    });
    const file = await createCsvFile(page, containerOf(path));
    const editorHandle = await openInEditor(page, path);
    await insertWithSlashMenu(page, editorHandle, 1, 'CSV table');
    await expect(
      page.getByText('Choose a CSV file in the sidebar.'),
    ).toBeVisible();

    await page.locator('#field-url').fill(file);
    await expect(rows(page)).toHaveCount(7);

    await savePage(page, path);
    await expect(rows(page)).toHaveCount(7);
  });

  test('shows the file to a visitor who cannot edit it', async ({ page }) => {
    const { path, file } = await createCsvPage(page);
    const reader = { username: 'csv-reader', password: 'csv-reader-secret' };
    const { apiURL, headers } = apiConfig();
    const created = await page.request.post(`${apiURL}/@users`, {
      headers,
      data: {
        ...reader,
        email: 'csv-reader@example.com',
        roles: ['Member'],
      },
    });
    expect(created.ok()).toBe(true);

    // The backend gives this visitor the download address of the file.
    const content = await page.request.get(`${apiURL}${path}`, {
      headers: apiConfig(reader).headers,
    });
    expect(await content.text()).toContain(`${file}/@@download/file`);

    await login(page, reader);
    await openInView(page, path);
    await expect(rows(page)).toHaveCount(7);
  });

  test('takes the download address of a file, but no other site', async ({
    page,
  }) => {
    const { path } = await createCsvPage(
      page,
      (url) => `${url}/@@download/file`,
    );
    await openInView(page, path);
    await expect(rows(page)).toHaveCount(7);

    for (const url of [
      'https://example.org/data.csv',
      '//example.org/data.csv',
    ]) {
      const external = await createNativeBlocksPage(page, [], {
        extra: [csvBlock(url)],
      });
      await openInView(page, external);
      await expect(
        page.getByText('Only CSV files of this site can be shown.'),
      ).toBeVisible();
      await expect(page.locator('main table')).toHaveCount(0);
    }
  });

  test('is translated to German', async ({ page }) => {
    await page.context().addCookies([
      {
        name: 'I18N_LANGUAGE',
        value: 'de',
        url: process.env.FRONTEND_URL || 'http://localhost:3000',
      },
    ]);
    const { path } = await createCsvPage(page);
    await openInView(page, path);
    await expect(
      page.getByRole('button', { name: 'Nach Budget sortieren' }),
    ).toBeVisible();
    await expect(
      page.getByRole('searchbox', { name: 'Tabelle filtern' }),
    ).toBeVisible();

    const empty = await createNativeBlocksPage(page, [], {
      extra: [csvBlock()],
    });
    await openInEditor(page, empty);
    await expect(
      page.getByText('Wählen Sie eine CSV-Datei in der Seitenleiste.'),
    ).toBeVisible();
  });
});
