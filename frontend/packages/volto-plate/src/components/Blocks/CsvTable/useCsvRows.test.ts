import { afterEach, describe, expect, it, vi } from 'vitest';
import { csvDownloadUrl, csvResponseState } from './useCsvRows';

// Volto's helpers, for a site with these settings.
const settings = vi.hoisted(() => ({
  apiPath: 'http://localhost:8080/Plone',
  publicURL: 'http://localhost:3000',
  subpathPrefix: '',
}));

vi.mock('@plone/volto/helpers/Url/Url', () => ({
  addSubpathPrefix: (path: string) =>
    path.startsWith(settings.subpathPrefix)
      ? path
      : settings.subpathPrefix + path,
  flattenToAppURL: (url: string) =>
    url.replace(settings.apiPath, '').replace(settings.publicURL, ''),
  isInternalURL: (url: string) =>
    url.includes(settings.apiPath) ||
    url.includes(settings.publicURL) ||
    url.startsWith('/'),
}));

afterEach(() => {
  settings.publicURL = 'http://localhost:3000';
  settings.subpathPrefix = '';
});

describe('csvDownloadUrl', () => {
  it('adds the download view to the path of a file', () => {
    expect(csvDownloadUrl('/wiki/data.csv')).toBe(
      '/wiki/data.csv/@@download/file',
    );
  });

  it('drops trailing slashes before adding the download view', () => {
    expect(csvDownloadUrl('/wiki/data.csv//')).toBe(
      '/wiki/data.csv/@@download/file',
    );
  });

  it('flattens an absolute address inside the site', () => {
    expect(csvDownloadUrl('http://localhost:8080/Plone/wiki/data.csv')).toBe(
      '/wiki/data.csv/@@download/file',
    );
    expect(csvDownloadUrl('http://localhost:3000/wiki/data.csv')).toBe(
      '/wiki/data.csv/@@download/file',
    );
  });

  it('keeps a path that already is the download address', () => {
    expect(csvDownloadUrl('/wiki/data.csv/@@download/file')).toBe(
      '/wiki/data.csv/@@download/file',
    );
  });

  it('keeps the file name after the download view', () => {
    expect(csvDownloadUrl('/wiki/data.csv/@@download/file/data.csv')).toBe(
      '/wiki/data.csv/@@download/file/data.csv',
    );
  });

  it('drops a trailing slash after the download address', () => {
    expect(csvDownloadUrl('/wiki/data.csv/@@download/file/')).toBe(
      '/wiki/data.csv/@@download/file',
    );
  });

  it('adds the field to a bare download view', () => {
    expect(csvDownloadUrl('/wiki/data.csv/@@download')).toBe(
      '/wiki/data.csv/@@download/file',
    );
    expect(csvDownloadUrl('/wiki/data.csv/@@download/')).toBe(
      '/wiki/data.csv/@@download/file',
    );
    expect(csvDownloadUrl('/wiki/data.csv/@@display-file')).toBe(
      '/wiki/data.csv/@@display-file/file',
    );
  });

  it('looks for the download view in the path only', () => {
    expect(csvDownloadUrl('/wiki/page?next=/x/@@download/file')).toBe(
      '/wiki/page/@@download/file',
    );
    expect(csvDownloadUrl('/wiki/data.csv#@@download/file')).toBe(
      '/wiki/data.csv/@@download/file',
    );
    expect(csvDownloadUrl('/wiki/data.csv/@@download/file?v=2')).toBe(
      '/wiki/data.csv/@@download/file',
    );
  });

  it('keeps a display-file address', () => {
    expect(csvDownloadUrl('/wiki/data.csv/@@display-file/file')).toBe(
      '/wiki/data.csv/@@display-file/file',
    );
  });

  it('flattens an absolute download address', () => {
    // As plone.restapi resolves a stored `resolveuid` link for a visitor
    // who cannot edit the file.
    expect(
      csvDownloadUrl(
        'http://localhost:8080/Plone/wiki/data.csv/@@download/file',
      ),
    ).toBe('/wiki/data.csv/@@download/file');
  });

  it('is null for an address outside the site', () => {
    expect(csvDownloadUrl('https://example.org/data.csv')).toBeNull();
    expect(
      csvDownloadUrl('https://example.org/data.csv/@@download/file'),
    ).toBeNull();
  });

  it.each([
    '//example.org/data.csv',
    '//example.org/data.csv/@@download/file',
    '/\\example.org/data.csv',
    '/\t/example.org/data.csv',
    'http://localhost:3000//example.org/data.csv',
    'https://example.org/data.csv?from=http://localhost:3000',
    'https://example.org/http://localhost:3000/data.csv',
  ])('is null for %j, which leaves the site', (url) => {
    expect(csvDownloadUrl(url)).toBeNull();
  });

  it('keeps the prefix of a site under a subpath', () => {
    settings.publicURL = 'http://localhost:3000/prefix';
    settings.subpathPrefix = '/prefix';
    const address = '/prefix/wiki/data.csv/@@download/file';
    expect(csvDownloadUrl('/wiki/data.csv')).toBe(address);
    expect(csvDownloadUrl('http://localhost:3000/prefix/wiki/data.csv')).toBe(
      address,
    );
    expect(csvDownloadUrl('http://localhost:8080/Plone/wiki/data.csv')).toBe(
      address,
    );
    expect(csvDownloadUrl('//example.org/data.csv')).toBeNull();
  });
});

describe('csvResponseState', () => {
  const CSV = 'Name;Ort\r\nJürgen;Köln\r\n';
  const ROWS = [
    ['Name', 'Ort'],
    ['Jürgen', 'Köln'],
  ];
  const response = (body: string | Uint8Array, type?: string, status = 200) =>
    new Response(body, {
      status,
      headers: type ? { 'Content-Type': type } : {},
    });

  it.each([
    'text/csv',
    'text/plain',
    'application/vnd.ms-excel',
    'application/octet-stream',
    undefined,
  ])('reads a CSV file served as %s', async (type) => {
    expect(await csvResponseState(response(CSV, type), 7)).toEqual({
      status: 'ready',
      rows: ROWS,
      key: 7,
    });
  });

  it('reads a CSV file in Windows encoding', async () => {
    const bytes = Uint8Array.from(Buffer.from(CSV, 'latin1'));
    expect(await csvResponseState(response(bytes, 'text/csv'), 1)).toEqual({
      status: 'ready',
      rows: ROWS,
      key: 1,
    });
  });

  it('says that a PDF is not a CSV file, whatever its type', async () => {
    const pdf = Uint8Array.from(
      Buffer.from(
        '%PDF-1.7\n%\xe2\xe3\xcf\xd3\n1 0 obj\n\x00\x01\x02',
        'latin1',
      ),
    );
    for (const type of ['application/pdf', 'text/csv', undefined]) {
      expect(await csvResponseState(response(pdf, type), 1)).toEqual({
        status: 'error',
        reason: 'notCsv',
      });
    }
  });

  it('says that a file without rows is empty', async () => {
    expect(await csvResponseState(response(' \n'), 1)).toEqual({
      status: 'error',
      reason: 'empty',
    });
  });

  it('gives the status of a failed request', async () => {
    expect(await csvResponseState(response('', undefined, 404), 1)).toEqual({
      status: 'error',
      reason: 'request',
      detail: '404',
    });
  });
});
