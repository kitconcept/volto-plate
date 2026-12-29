import { expect, type Page } from '@playwright/test';

import { createContent } from '../tests/content';

/** CSV as a German Excel export or a text editor copies it. */
export const CSV_TEXT = `Work package;Budget;Lead
Coordination;120000;"Beck, Clara"
Synthesis;250000;Miriam Vogt
Measurement;80000;Sophie Lang
`;

/** What a code editor (VS Code, Cursor) puts on the clipboard as HTML. */
export const codeEditorHtml = (text: string) =>
  `<meta charset='utf-8'><div style="color: #d4d4d4;font-family: Menlo, monospace;white-space: pre;">${text
    .trim()
    .split('\n')
    .map(
      (line) =>
        `<div><span style="color: #d4d4d4;">${line.replaceAll('"', '&quot;')}</span></div>`,
    )
    .join('')}</div>`;

export const MARKDOWN_TABLE = `| A | B |
| --- | --- |
| one | **two** |`;

/** A CSV file with enough rows for the filter field of the view. */
export const CSV_FILE = `Work package;Budget;Lead
WP1;120000;Beck, Clara
WP2;250000;Miriam Vogt
WP3;80000;Sophie Lang
WP4;95000;Jonas Weber
WP5;30000;Miriam Vogt
WP6;45000;Lena Fischer
`;

export const fileField = (
  text: string | Buffer,
  filename = 'data.csv',
  contentType = 'text/csv',
) => ({
  data: Buffer.from(text).toString('base64'),
  encoding: 'base64',
  filename,
  'content-type': contentType,
});

/** The start of a PDF file, with the binary bytes a PDF has. */
export const PDF_FILE = Buffer.from(
  '%PDF-1.7\n%\xe2\xe3\xcf\xd3\n1 0 obj\n<< /Length 8 >>\nstream\n\x00\x01\x02\x9c\n',
  'latin1',
);

/**
 * Creates a file in the container and returns its path: `data.csv` with the
 * text, or the file of the given upload field.
 */
export async function createCsvFile(
  page: Page,
  container: string,
  text: string | Buffer = CSV_FILE,
  file = fileField(text),
) {
  await createContent(page, {
    contentType: 'File',
    contentId: file.filename,
    contentTitle: file.filename,
    path: container,
    bodyModifier: (body) => ({ ...body, file }),
  });
  return `${container}/${file.filename}`;
}

/** The address of the REST API and the Basic auth header of a user. */
export function apiConfig({ username = 'admin', password = 'secret' } = {}) {
  const hostname = process.env.BACKEND_HOST || '127.0.0.1';
  const siteId = process.env.SITE_ID || 'plone';
  return {
    apiURL: process.env.API_PATH || `http://${hostname}:55001/${siteId}`,
    headers: {
      Accept: 'application/json',
      Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`,
    },
  };
}

/** Changes a content item through the REST API. */
export async function patchContent(
  page: Page,
  path: string,
  data: Record<string, unknown>,
) {
  const { apiURL, headers } = apiConfig();
  const response = await page.request.patch(`${apiURL}${path}`, {
    headers,
    data,
  });
  expect(response.ok()).toBe(true);
}
