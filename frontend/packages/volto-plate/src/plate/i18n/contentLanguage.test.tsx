import * as React from 'react';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { IntlProvider } from 'react-intl';
import { act, create } from 'react-test-renderer';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import CsvTableView from '../../components/Blocks/CsvTable/View';
import WikiPageDiff from '../../components/PlateDiff/WikiPageDiff';
import PlateEditorForm from '../../components/PlateEditorForm/PlateEditorForm';
import PlateEditorRenderer from '../../components/PlateEditorRenderer/PlateEditorRenderer';
import {
  ContentLanguageProvider,
  getContentLanguage,
  getTranslationLanguage,
  useContentLanguage,
} from './contentLanguage';
import {
  loadContentMessages,
  resetContentMessages,
  RETRIES,
  RETRY_AFTER,
  RETRY_LATER,
} from './contentTranslation';

// Every editor and renderer this package creates, with the content language
// it was given and the one its blocks find around them.
const created = vi.hoisted(
  () => [] as { component: string; given: unknown; around: unknown }[],
);
const passThrough = vi.hoisted(
  () =>
    ({ children }: { children?: unknown }) =>
      children,
);
const store = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
  location: {} as { state?: unknown },
  // The languages whose texts were asked for.
  loaded: [] as string[],
  load: (_language: string): Promise<Record<string, string> | null> =>
    Promise.resolve({}),
}));

vi.mock('@plone/plate/components/editor', async () => {
  const { useContentLanguage: around } = await import('./contentLanguage');
  const record =
    (component: string) => (props: { contentLanguage?: string }) => {
      created.push({
        component,
        given: props.contentLanguage,
        around: around(),
      });
      return null;
    };
  return {
    PlateEditor: record('PlateEditor'),
    PlateRenderer: record('PlateRenderer'),
    PlateController: ({ children }: React.PropsWithChildren) => children,
  };
});

// Volto and the parts of the package that need it.
vi.mock('react-redux', () => ({
  useSelector: (selector: (state: unknown) => unknown) => selector(store.state),
  useDispatch: () => () => {},
}));
vi.mock('react-router-dom', () => ({ useLocation: () => store.location }));
vi.mock('@plone/volto/helpers/Url/Url', () => ({
  addSubpathPrefix: (path: string) => path,
  flattenToAppURL: (url: string) => url,
  isInternalURL: () => true,
}));
vi.mock('@plone/volto/helpers/BodyClass/BodyClass', () => ({
  default: () => null,
}));
vi.mock('@plone/volto/actions/sidebar/sidebar', () => ({
  setSidebarTab: () => ({}),
}));
vi.mock('./localeMessages', () => ({
  loadLocaleMessages: (language: string) => {
    store.loaded.push(language);
    return store.load(language);
  },
}));
vi.mock('../presets/wiki-editor', () => ({ default: { plugins: [] } }));
vi.mock('../presets/wiki-renderer', () => ({ default: { plugins: [] } }));
vi.mock('../plugins/volto-title', () => ({
  TITLE_BLOCK_TYPE: 'title',
  TitleMetadataContext: React.createContext(''),
}));
vi.mock('../host-insets', () => ({ observeVoltoInsets: () => () => {} }));
vi.mock('../context/PlatePluginsProvider', () => ({
  PlatePluginsProvider: passThrough,
}));
vi.mock('../context/InlineCommentsProvider', () => ({
  InlineCommentsProvider: passThrough,
}));
vi.mock('../../components/Blocks/ErrorBoundary', () => ({
  ErrorBoundary: passThrough,
}));
vi.mock('../../components/PlateEditorRenderer/MentionLinkTarget', () => ({
  default: () => null,
}));
vi.mock('../../components/PlateDiff/DiffPlugin', () => ({ DiffPlugin: {} }));
vi.mock('../../components/Blocks/CsvTable/useCsvRows', () => ({
  useCsvRows: () => ({ status: 'ready', rows: [['a'], ['1']], key: 1 }),
}));

const paragraph = (id: string, text: string) => ({
  type: 'p',
  id,
  children: [{ text }],
});

const page = (language: unknown, text = 'Text') => ({
  '@id': '/wiki/page',
  title: 'Page',
  ...(language !== undefined && { language }),
  blocks: {
    main: { '@type': 'plate', value: [paragraph('p', text)] },
  },
});

const render = (element: React.ReactElement) =>
  renderToStaticMarkup(
    // The interface is in a third language: nothing may fall back to it.
    <IntlProvider locale="fr" messages={{}} onError={() => {}}>
      {element}
    </IntlProvider>,
  );

/** Renders every place of the package that creates an editor or a renderer. */
function renderEveryPlace(language: unknown) {
  created.length = 0;
  const content = page(language);
  render(
    <PlateEditorForm
      content={content}
      intl={{ locale: 'fr', formatMessage: () => '' }}
    />,
  );
  render(<PlateEditorRenderer content={content as any} />);
  render(
    <WikiPageDiff one={content} two={page(language, 'New')} view="split" />,
  );
  render(
    <WikiPageDiff one={content} two={page(language, 'New')} view="unified" />,
  );
  const inPage = created.at(-1)!.around as string | undefined;
  render(
    <ContentLanguageProvider value={inPage}>
      <CsvTableView data={{ url: '/wiki/data.csv' }} />
    </ContentLanguageProvider>,
  );
  return created.map(({ component }) => component);
}

beforeEach(() => {
  store.state = { site: { data: { 'plone.default_language': 'de' } } };
  store.location = {};
  store.load = () => Promise.resolve({});
});

describe('the content language', () => {
  it('is the language of the page, or the default language of the site', () => {
    const site = { 'plone.default_language': 'de' };
    expect(getContentLanguage({ token: 'it', title: 'Italiano' }, site)).toBe(
      'it',
    );
    expect(getContentLanguage('en', site)).toBe('en');
    expect(getContentLanguage('', site)).toBe('de');
    expect(getContentLanguage({ token: '' }, site)).toBe('de');
    expect(getContentLanguage(undefined, site)).toBe('de');
    expect(getContentLanguage(null, {})).toBeUndefined();
    expect(getContentLanguage(undefined)).toBeUndefined();
  });

  it('is undefined for a block outside a page', () => {
    const Probe = () => <>{String(useContentLanguage())}</>;
    expect(renderToStaticMarkup(<Probe />)).toBe('undefined');
  });
});

describe('the editor of a page', () => {
  const calculating = [
    {
      type: 'table',
      id: 'table',
      children: [
        {
          type: 'tr',
          children: [{ type: 'td', children: [paragraph('a', '1')] }],
        },
        {
          type: 'tr',
          footer: true,
          children: [
            { type: 'td', calc: 'sum', children: [paragraph('b', '1')] },
          ],
        },
      ],
    },
  ];
  // In the browser, with a French interface and an Italian page.
  const open = async (nodes: object[]) => {
    resetContentMessages();
    created.length = 0;
    const content = {
      ...page('it'),
      blocks: { main: { '@type': 'plate', value: nodes } },
    };
    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <IntlProvider locale="fr" messages={{}} onError={() => {}}>
          <PlateEditorForm
            content={content}
            intl={{ locale: 'fr', formatMessage: () => '' }}
          />
        </IntlProvider>,
      );
    });
    return {
      // Whether the editor was rendered.
      opened: () => created.length > 0,
      message: () =>
        renderer.root
          .findByProps({ className: 'plate-editor-message' })
          .children.join(''),
      close: () => act(async () => renderer.unmount()),
    };
  };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('without a table that calculates opens at once, also without the texts', async () => {
    store.load = () => new Promise(() => {});
    const form = await open([paragraph('p', 'Text')]);
    expect(form.opened()).toBe(true);
    expect(created[0].given).toBe('it');
    expect(form.message()).toBe('');
    await form.close();
  });

  it('with a table that calculates opens when the texts are there, without a message meanwhile', async () => {
    let arrive!: () => void;
    store.load = () => new Promise((resolve) => (arrive = () => resolve({})));
    const form = await open(calculating);
    // What it writes into the table must not depend on the moment.
    expect(form.opened()).toBe(false);
    expect(form.message()).toBe('');

    await act(async () => arrive());
    expect(form.opened()).toBe(true);
    expect(created[0].given).toBe('it');
    expect(form.message()).toBe('');
    await form.close();
  });

  it('says why it stays closed, then to reload, and opens when it can', async () => {
    let online = false;
    store.load = () =>
      online ? Promise.resolve({}) : Promise.reject(new Error('offline'));
    const form = await open(calculating);
    // The live region is there before it says anything.
    expect(form.opened()).toBe(false);
    expect(form.message()).toMatch(
      /\(italien\) could not be loaded\. Trying again…$/,
    );

    for (let failure = 1; failure < RETRIES; failure += 1) {
      await act(async () => vi.advanceTimersByTimeAsync(RETRY_AFTER));
    }
    expect(form.opened()).toBe(false);
    expect(form.message()).toMatch(
      /\(italien\) could not be loaded\. Reload the page to try again\.$/,
    );

    online = true;
    await act(async () => vi.advanceTimersByTimeAsync(RETRY_LATER));
    expect(form.opened()).toBe(true);
    expect(form.message()).toBe('');
    await form.close();
  });

  it('opens at once when the interface has the content language', async () => {
    resetContentMessages();
    created.length = 0;
    render(
      <PlateEditorForm
        content={{
          ...page('fr'),
          blocks: { main: { '@type': 'plate', value: calculating } },
        }}
        intl={{ locale: 'fr', formatMessage: () => '' }}
      />,
    );
    expect(created.length).toBe(1);
  });

  it('of a new translation writes in the language of the translation', async () => {
    await Promise.all(['en', 'de'].map((lng) => loadContentMessages(lng)));
    // The add form of a translation: its data has the default language of
    // the site, Volto has the language of the translation in the location.
    const add = (location: { state?: unknown }) => {
      store.location = location;
      created.length = 0;
      render(
        <PlateEditorForm
          content={page({ token: 'de' })}
          intl={{ locale: 'fr', formatMessage: () => '' }}
        />,
      );
      return created.map(({ given, around }) => [given, around]);
    };
    expect(
      add({ state: { translationOf: '/wiki/seite', language: 'en' } }),
    ).toEqual([['en', 'en']]);
    // Any other form follows its data.
    expect(add({ state: { language: 'en' } })).toEqual([['de', 'de']]);
    expect(add({})).toEqual([['de', 'de']]);

    expect(
      getTranslationLanguage({
        state: { translationOf: '/a', language: { token: 'it' } },
      }),
    ).toBe('it');
    expect(getTranslationLanguage({ state: null })).toBeUndefined();
    expect(getTranslationLanguage(undefined)).toBeUndefined();
  });
});

describe('the view of a page', () => {
  const table = (calc?: string) => ({
    type: 'table',
    id: 'table',
    children: [
      {
        type: 'tr',
        children: [{ type: 'td', children: [paragraph('a', '1')] }],
      },
      {
        type: 'tr',
        footer: true,
        children: [
          {
            type: 'td',
            ...(calc && { calc }),
            children: [paragraph('b', '1')],
          },
        ],
      },
    ],
  });
  // In the browser, where effects run. The interface is French.
  const view = async (nodes: object[]) => {
    resetContentMessages();
    store.loaded.length = 0;
    const content = {
      ...page('de'),
      blocks: { main: { '@type': 'plate', value: nodes } },
    };
    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <IntlProvider locale="fr" messages={{}} onError={() => {}}>
          <PlateEditorRenderer content={content as any} />
        </IntlProvider>,
      );
    });
    await act(async () => renderer.unmount());
    return store.loaded;
  };

  it('loads the texts of the content language for a table that calculates', async () => {
    expect(await view([paragraph('p', 'Text'), table('sum')])).toEqual(['de']);
  });

  it('loads nothing for a page without such a table', async () => {
    expect(await view([paragraph('p', 'Text')])).toEqual([]);
    expect(await view([paragraph('p', 'Text'), table()])).toEqual([]);
  });
});

describe('every editor and renderer of the package gets the content language', () => {
  beforeAll(async () => {
    await Promise.all(
      ['it', 'de', 'en'].map((lng) => loadContentMessages(lng)),
    );
  });

  const PLACES = [
    'PlateEditor', // the editor of the page
    'PlateRenderer', // the view of the page
    'PlateRenderer', // history diff, split view: the older side
    'PlateRenderer', // history diff, split view: the newer side
    'PlateRenderer', // history diff, unified view
    'PlateRenderer', // CSV table
  ];

  it.each([
    ['a page with a language', { token: 'it', title: 'Italiano' }, 'de', 'it'],
    ['a page with a language token', 'it', 'de', 'it'],
    ['a page without one on a German site', undefined, 'de', 'de'],
    ['a page with an empty one on a German site', { token: '' }, 'de', 'de'],
    ['a page without one on an English site', undefined, 'en', 'en'],
  ])('%s', (_name, language, siteLanguage, expected) => {
    store.state = {
      site: { data: { 'plone.default_language': siteLanguage } },
    };
    expect(renderEveryPlace(language)).toEqual(PLACES);
    expect(created.map(({ given }) => given)).toEqual(
      PLACES.map(() => expected),
    );
    // Blocks inside them, like the CSV table, find the same language.
    expect(created.map(({ around }) => around)).toEqual(
      PLACES.map(() => expected),
    );
  });

  it('the two sides of the split diff have the languages of their versions', () => {
    created.length = 0;
    render(
      <WikiPageDiff one={page('de')} two={page('en', 'New')} view="split" />,
    );
    expect(created.map(({ given }) => given)).toEqual(['de', 'en']);
    created.length = 0;
    render(
      <WikiPageDiff one={page('de')} two={page('en', 'New')} view="unified" />,
    );
    expect(created.map(({ given }) => given)).toEqual(['en']);
  });

  /**
   * The places of a source text that create an editor or a renderer without
   * the content language: JSX elements and `createElement` calls.
   */
  const createdWithout = (source: string) => {
    const places: string[] = [];
    const start =
      /<Plate(?:Editor|Renderer)\b|createElement\(\s*Plate(?:Editor|Renderer)\b/g;
    for (const match of source.matchAll(start)) {
      const call = match[0].startsWith('createElement');
      // To the end of the opening tag, or of the call: a `>` or a `)` that
      // is not inside braces or parentheses of the properties.
      let depth = 0;
      let end = match.index + match[0].length;
      for (; end < source.length; end += 1) {
        const char = source[end];
        if (char === '{' || char === '(') depth += 1;
        else if (char === '}' || char === ')') {
          if (depth === 0) break;
          depth -= 1;
        } else if (!call && char === '>' && depth === 0) break;
      }
      const text = source.slice(match.index, end);
      if (!/\bcontentLanguage\b/.test(text)) places.push(text);
    }
    return places;
  };

  it('the check of the source files finds what it should', () => {
    expect(createdWithout('<PlateRenderer value={value} />')).toHaveLength(1);
    expect(
      createdWithout('<PlateRenderer value={value} contentLanguage={x} />'),
    ).toEqual([]);
    // An arrow function or an element in a property before it.
    expect(
      createdWithout(
        '<PlateEditor onChange={(o) => set(o)} icon={<b>x</b>} contentLanguage="en">',
      ),
    ).toEqual([]);
    expect(
      createdWithout('<PlateEditor onChange={(o) => set(o)} icon={<b>x</b>}>'),
    ).toHaveLength(1);
    expect(
      createdWithout('React.createElement(PlateRenderer, { value: f(x) })'),
    ).toHaveLength(1);
    expect(
      createdWithout(
        'createElement(PlateEditor, { value: f(x), contentLanguage })',
      ),
    ).toEqual([]);
    expect(createdWithout('<PlateRendererProps>')).toEqual([]);
  });

  it('no source file creates one without it', () => {
    const src = join(__dirname, '..', '..');
    const files = (readdirSync(src, { recursive: true }) as string[]).filter(
      (file) => /\.(tsx?|jsx?)$/.test(file) && !/\.test\./.test(file),
    );
    const without = files.flatMap((file) =>
      createdWithout(readFileSync(join(src, file), 'utf8')).map(() => file),
    );
    expect(files.length).toBeGreaterThan(60);
    expect(without).toEqual([]);
  });
});
