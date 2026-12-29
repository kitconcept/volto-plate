import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import CsvTableEdit from './Edit';
import CsvTableView from './View';

vi.mock('@plone/volto/helpers/Url/Url', () => ({
  addSubpathPrefix: (path: string) => path,
  flattenToAppURL: (url: string) => url,
  isInternalURL: (url: string) => url.startsWith('/'),
}));

// The renderer of the table needs Volto, and is not reached without rows.
vi.mock('../../../plate/presets/wiki-renderer', () => ({ default: {} }));
vi.mock('../../../plate/context/PlatePluginsProvider', () => ({
  PlatePluginsProvider: () => null,
}));

// The block reads the language of its page, which the page takes from Volto.
vi.mock('react-redux', () => ({ useSelector: () => undefined }));
vi.mock('../../../plate/i18n/localeMessages', () => ({
  loadLocaleMessages: () => Promise.resolve({}),
}));

// The English texts are enough here.
vi.mock('react-intl', async (original) => ({
  ...(await original<typeof import('react-intl')>()),
  useIntl: () => ({
    locale: 'en',
    formatMessage: (message: { defaultMessage: string }) =>
      message.defaultMessage,
  }),
}));

// As the server renders the block, and the browser before its effects run.
const render = renderToStaticMarkup;

const HINT = 'Choose a CSV file in the sidebar.';

describe('a CSV table block without a file', () => {
  it('shows nothing in the view', () => {
    expect(render(<CsvTableView data={{}} />)).toBe('');
    expect(render(<CsvTableView data={{ url: '' }} />)).toBe('');
  });

  it('shows the hint in the editor', () => {
    const edit = render(<CsvTableEdit {...({ data: {} } as any)} />);
    expect(edit).toContain(`<p class="csv-table-message">${HINT}</p>`);
  });
});

describe('a CSV table block with a file', () => {
  it('says that it loads the file, in the view and in the editor', () => {
    const data = { url: '/wiki/data.csv' };
    const loading = '<p class="csv-table-message">Loading the CSV file…</p>';
    expect(render(<CsvTableView data={data} />)).toBe(loading);
    expect(render(<CsvTableEdit {...({ data } as any)} />)).toContain(loading);
  });
});
