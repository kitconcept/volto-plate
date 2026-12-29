import * as React from 'react';
import { createIntl } from 'react-intl';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  contentTranslation,
  loadContentMessages,
  resetContentMessages,
  RETRIES,
  RETRY_AFTER,
  RETRY_LATER,
  useContentTranslation,
} from './contentTranslation';
import { calcUpdates } from '@plone/plate/components/editor/plugins/table/table-calc';
import { loadLocaleMessages } from './localeMessages';

vi.mock('./localeMessages', () => ({ loadLocaleMessages: vi.fn() }));

const KEY = 'plate.table.skippedCells';
const SKIPPED = { defaultValue: '{{count}} skipped', count: 1 };

// The files of the site, by their names.
const FILES: Record<string, Record<string, string>> = {
  de: { [KEY]: '{count} übersprungen' },
  en: { [KEY]: '' },
  pt_BR: { [KEY]: '{count} ignoradas' },
  it: { [KEY]: '{count} ignorate' },
  it_CH: { [KEY]: '{count} saltate' },
};
const fileName = (language: string) => {
  const [base, region] = language.split(/[-_]/);
  return region ? `${base}_${region.toUpperCase()}` : base;
};
// A missing file is `null`; a file that can't be loaded now rejects.
const offline = new Set<string>();
const load = vi.fn(async (language: string) => {
  const name = fileName(language);
  if (offline.has(name)) throw new Error('Loading chunk failed');
  return FILES[name] ?? null;
});

const intlIn = (locale: string) =>
  createIntl({
    locale,
    messages: FILES[fileName(locale)] ?? {},
    onError: () => {},
  });
const interfaceIn = (locale: string) => contentTranslation(intlIn(locale));

beforeEach(() => {
  resetContentMessages();
  offline.clear();
  load.mockClear();
  vi.mocked(loadLocaleMessages).mockImplementation(load);
});

describe('the translation for the editor and the renderer', () => {
  it('answers in the language of the interface without `lng`', () => {
    const { t, language } = interfaceIn('de');
    expect(language).toBe('de');
    expect(t(KEY, SKIPPED)).toBe('1 übersprungen');
  });

  it('answers a call with `lng` in that language, once its messages are loaded', async () => {
    const { t } = interfaceIn('en');
    // Not loaded yet: the language of the interface.
    expect(t(KEY, { ...SKIPPED, lng: 'de' })).toBe('1 skipped');
    await loadContentMessages('de', load);
    expect(t(KEY, { ...SKIPPED, lng: 'de' })).toBe('1 übersprungen');
    expect(t(KEY, SKIPPED)).toBe('1 skipped');
  });

  it('answers an English page in English in a German interface', async () => {
    const { t } = interfaceIn('de');
    await loadContentMessages('en', load);
    expect(t(KEY, { ...SKIPPED, lng: 'en' })).toBe('1 skipped');
    expect(t(KEY, { ...SKIPPED, count: 3, lng: 'en' })).toBe('3 skipped');
    expect(t(KEY, SKIPPED)).toBe('1 übersprungen');
  });

  it('does not pass `lng` on as a value of the message', async () => {
    await loadContentMessages('de', load);
    expect(
      interfaceIn('en').t('x', { defaultValue: '{{lng}}', lng: 'de' }),
    ).toBe('{lng}');
  });

  it('takes pt_BR, pt-br and pt-BR for one language', async () => {
    const { t } = interfaceIn('en');
    await loadContentMessages('pt-br', load);
    for (const lng of ['pt_BR', 'pt-br', 'pt-BR']) {
      expect(t(KEY, { ...SKIPPED, lng })).toBe('1 ignoradas');
    }
    // The file of the region and the file of the language, once.
    await loadContentMessages('pt_BR', load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('loads the messages of a language once', async () => {
    await Promise.all([
      loadContentMessages('de', load),
      loadContentMessages('de', load),
    ]);
    await loadContentMessages('de', load);
    expect(load).toHaveBeenCalledTimes(1);
  });
});

describe('a language with a region', () => {
  it('is answered from the messages of the language when the region has none', async () => {
    const { t } = interfaceIn('en');
    await loadContentMessages('de-at', load);
    expect(load.mock.calls.map(([language]) => language)).toEqual([
      'de-at',
      'de',
    ]);
    expect(t(KEY, { ...SKIPPED, lng: 'de-at' })).toBe('1 übersprungen');
    expect(t(KEY, { ...SKIPPED, lng: 'de-AT' })).toBe('1 übersprungen');
  });

  it('is answered from the messages of the region when there are some', async () => {
    const { t } = interfaceIn('en');
    await loadContentMessages('it-ch', load);
    expect(t(KEY, { ...SKIPPED, lng: 'it-ch' })).toBe('1 saltate');
  });

  it('is answered text by text: region, language, interface', async () => {
    // The file of the region has other texts of the site, but not this one.
    FILES.de_AT = { 'Some other text': 'Ein anderer Text', [KEY]: '' };
    FILES.fr_CA = { 'Some other text': 'Un autre texte' };
    FILES.fr = { 'Some other text': 'Un autre texte' };
    try {
      await loadContentMessages('de-at', load);
      await loadContentMessages('fr-ca', load);
      expect(interfaceIn('en').t(KEY, { ...SKIPPED, lng: 'de-at' })).toBe(
        '1 übersprungen',
      );
      expect(
        interfaceIn('en').t('Some other text', {
          defaultValue: 'Some other text',
          lng: 'de-at',
        }),
      ).toBe('Ein anderer Text');
      // Neither the region nor the language has it: the interface.
      expect(interfaceIn('de').t(KEY, { ...SKIPPED, lng: 'fr-ca' })).toBe(
        '1 übersprungen',
      );
    } finally {
      delete FILES.de_AT;
      delete FILES.fr_CA;
      delete FILES.fr;
    }
  });

  it('of English is answered with the source text', async () => {
    await loadContentMessages('en-gb', load);
    expect(interfaceIn('de').t(KEY, { ...SKIPPED, lng: 'en-gb' })).toBe(
      '1 skipped',
    );
  });

  it('is answered in German also when the interface is German', async () => {
    const { t } = interfaceIn('de');
    await loadContentMessages('de-at', load);
    expect(t(KEY, { ...SKIPPED, lng: 'de-at' })).toBe('1 übersprungen');
  });

  it('falls back to the interface only for a language without any messages', async () => {
    const { t } = interfaceIn('de');
    await loadContentMessages('hu-hu', load);
    expect(load.mock.calls.map(([language]) => language)).toEqual([
      'hu-hu',
      'hu',
    ]);
    expect(t(KEY, { ...SKIPPED, lng: 'hu-hu' })).toBe('1 übersprungen');
    // That is known now, and not asked again.
    await loadContentMessages('hu-hu', load);
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('a file that could not be loaded', () => {
  it('rejects, and is tried again by the next call', async () => {
    const { t } = interfaceIn('en');
    offline.add('de');
    await expect(loadContentMessages('de', load)).rejects.toThrow();
    expect(t(KEY, { ...SKIPPED, lng: 'de' })).toBe('1 skipped');

    offline.clear();
    await loadContentMessages('de', load);
    expect(load).toHaveBeenCalledTimes(2);
    expect(t(KEY, { ...SKIPPED, lng: 'de' })).toBe('1 übersprungen');
  });

  it('also when it is the file of the language of a region', async () => {
    offline.add('de');
    await expect(loadContentMessages('de-at', load)).rejects.toThrow();
    offline.clear();
    await loadContentMessages('de-at', load);
    expect(interfaceIn('en').t(KEY, { ...SKIPPED, lng: 'de-at' })).toBe(
      '1 übersprungen',
    );
  });
});

describe('the note of a table calculation', () => {
  const cell = (text: string, extra = {}) => ({
    type: 'td',
    ...extra,
    children: [{ type: 'p', children: [{ text }] }],
  });
  const row = (cells: object[], extra = {}) => ({
    type: 'tr',
    ...extra,
    children: cells,
  });
  // A German table whose footer was calculated with the given note.
  const table = (result: string) =>
    ({
      type: 'table',
      children: [
        row([{ ...cell('Budget'), type: 'th' }]),
        row([cell('1.200,50')]),
        row([cell('300')]),
        row([cell('n/a')]),
        row([cell(result, { calc: 'sum' })], { footer: true }),
      ],
    }) as any;
  const results = (stored: string, t: ReturnType<typeof interfaceIn>['t']) =>
    calcUpdates(table(stored), 'de', t).map((update) => update.text);

  it('is rewritten by the next calculation once the texts are there', async () => {
    const { t } = interfaceIn('en');
    // Calculated before the texts of the page's language arrived: German
    // numbers, the note in the language of the interface.
    expect(results('', t)).toEqual(['1.500,50 (1 skipped)']);
    // While they are missing, the table stays as it is.
    expect(results('1.500,50 (1 skipped)', t)).toEqual([]);

    await loadContentMessages('de', load);
    // The next change in the table calculates it again.
    expect(results('1.500,50 (1 skipped)', t)).toEqual([
      '1.500,50 (1 übersprungen)',
    ]);
    expect(results('1.500,50 (1 übersprungen)', t)).toEqual([]);
  });
});

describe('useContentTranslation', () => {
  type Options = Parameters<typeof useContentTranslation>[2];
  type Result = ReturnType<typeof useContentTranslation>;
  let seen: Result;
  const Probe = (props: {
    locale: string;
    language?: string;
    options?: Options;
  }) => {
    const intl = React.useMemo(() => intlIn(props.locale), [props.locale]);
    seen = useContentTranslation(intl, props.language, props.options);
    return null;
  };
  // The editor of a page with a table that calculates, and of any other.
  const EDITOR: Options = { follow: 'loaded', wait: true };
  const PLAIN_EDITOR: Options = { follow: 'loaded' };
  const mount = async (props: React.ComponentProps<typeof Probe>) => {
    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(<Probe {...props} />);
    });
    return {
      update: (next: React.ComponentProps<typeof Probe>) =>
        act(async () => renderer.update(<Probe {...next} />)),
      unmount: () => act(async () => renderer.unmount()),
    };
  };
  const note = (lng: string | undefined) => seen.t!(KEY, { ...SKIPPED, lng });

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is ready at once when the interface has the content language', async () => {
    const Sync = () => {
      seen = useContentTranslation(intlIn('de'), 'de', EDITOR);
      return null;
    };
    // Already in the first rendering, as on the server.
    create(<Sync />);
    expect(seen.status).toBe('ready');
    expect(seen.contentLanguage).toBe('de');
    expect(load).not.toHaveBeenCalled();
  });

  it('an editor waits for the texts of the content language', async () => {
    let arrive!: () => void;
    load.mockImplementationOnce(
      () => new Promise((resolve) => (arrive = () => resolve(FILES.de))),
    );
    const { unmount } = await mount({
      locale: 'en',
      language: 'de',
      options: EDITOR,
    });
    expect(seen.status).toBe('loading');
    expect(seen.contentLanguage).toBeUndefined();

    await act(async () => arrive());
    expect(seen.status).toBe('ready');
    expect(seen.contentLanguage).toBe('de');
    expect(note(seen.contentLanguage)).toBe('1 übersprungen');
    await unmount();
  });

  it('an editor stays closed while the texts cannot be loaded, and opens when they can', async () => {
    offline.add('de');
    const { unmount } = await mount({
      locale: 'en',
      language: 'de',
      options: EDITOR,
    });
    expect(seen.status).toBe('failed');
    expect(seen.contentLanguage).toBeUndefined();

    expect(seen.failures).toBe(1);
    // Tried again, and again.
    await act(async () => vi.advanceTimersByTimeAsync(RETRY_AFTER));
    expect(seen.status).toBe('failed');
    expect(seen.failures).toBe(2);
    expect(load).toHaveBeenCalledTimes(2);

    offline.clear();
    await act(async () => vi.advanceTimersByTimeAsync(RETRY_AFTER));
    expect(seen.status).toBe('ready');
    expect(seen.contentLanguage).toBe('de');
    expect(note(seen.contentLanguage)).toBe('1 übersprungen');
    await unmount();
  });

  it('after some failures it asks less often, and still opens when it can', async () => {
    offline.add('de');
    const { unmount } = await mount({
      locale: 'en',
      language: 'de',
      options: EDITOR,
    });
    for (let failure = 1; failure < RETRIES; failure += 1) {
      await act(async () => vi.advanceTimersByTimeAsync(RETRY_AFTER));
    }
    expect(seen.failures).toBe(RETRIES);
    expect(load).toHaveBeenCalledTimes(RETRIES);

    await act(async () => vi.advanceTimersByTimeAsync(RETRY_AFTER * 3));
    expect(load).toHaveBeenCalledTimes(RETRIES);
    offline.clear();
    await act(async () => vi.advanceTimersByTimeAsync(RETRY_LATER));
    expect(seen.status).toBe('ready');
    expect(seen.failures).toBe(0);
    await unmount();
  });

  it('an editor of a page without a calculation opens at once and gets the texts behind', async () => {
    let arrive!: () => void;
    load.mockImplementationOnce(
      () => new Promise((resolve) => (arrive = () => resolve(FILES.de))),
    );
    const Sync = () => {
      seen = useContentTranslation(intlIn('en'), 'de', PLAIN_EDITOR);
      return null;
    };
    let renderer!: ReturnType<typeof create>;
    // Open in the first rendering, with the language of the page: the
    // numbers of a table are read the right way from the start.
    renderer = create(<Sync />);
    expect(seen.status).toBe('ready');
    expect(seen.contentLanguage).toBe('de');
    await act(async () => renderer.update(<Sync />));
    // A note written before the texts arrive is in the interface language.
    expect(note('de')).toBe('1 skipped');

    await act(async () => arrive());
    // The same `t` answers in the language of the page now: the next
    // calculation of the table writes the note again.
    expect(note('de')).toBe('1 übersprungen');
    await act(async () => renderer.unmount());
  });

  it('an editor of a page without a calculation stays open when the texts fail', async () => {
    offline.add('de');
    const { unmount } = await mount({
      locale: 'en',
      language: 'de',
      options: PLAIN_EDITOR,
    });
    expect(seen.status).toBe('ready');
    expect(seen.contentLanguage).toBe('de');
    offline.clear();
    await act(async () => vi.advanceTimersByTimeAsync(RETRY_AFTER));
    expect(note('de')).toBe('1 übersprungen');
    await unmount();
  });

  it('counts the failures of each language on their own', async () => {
    offline.add('de');
    const { update, unmount } = await mount({
      locale: 'en',
      language: 'de',
      options: EDITOR,
    });
    for (let failure = 1; failure < RETRIES; failure += 1) {
      await act(async () => vi.advanceTimersByTimeAsync(RETRY_AFTER));
    }
    expect(seen.failures).toBe(RETRIES);

    // The Language field changes to Italian, whose file is slow.
    let fail!: () => void;
    load.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => (fail = () => reject(new Error()))),
    );
    await update({ locale: 'en', language: 'it', options: EDITOR });
    // Nothing failed for Italian yet.
    expect(seen.status).toBe('loading');
    expect(seen.failures).toBe(0);

    // Its first failure is tried again soon.
    await act(async () => fail());
    expect(seen.status).toBe('failed');
    expect(seen.failures).toBe(1);
    await act(async () => vi.advanceTimersByTimeAsync(RETRY_AFTER));
    expect(seen.status).toBe('ready');
    expect(seen.contentLanguage).toBe('it');
    await unmount();
  });

  it('an open editor tries a new language again soon, also after earlier failures', async () => {
    offline.add('de');
    const { update, unmount } = await mount({
      locale: 'en',
      language: 'de',
      options: EDITOR,
    });
    for (let failure = 1; failure < RETRIES; failure += 1) {
      await act(async () => vi.advanceTimersByTimeAsync(RETRY_AFTER));
    }
    offline.clear();
    await act(async () => vi.advanceTimersByTimeAsync(RETRY_LATER));
    expect(seen.contentLanguage).toBe('de');

    // One failed request for the next language.
    offline.add('it');
    await update({ locale: 'en', language: 'it', options: EDITOR });
    expect(seen.contentLanguage).toBe('de');
    offline.clear();
    await act(async () => vi.advanceTimersByTimeAsync(RETRY_AFTER));
    expect(seen.contentLanguage).toBe('it');
    await unmount();
  });

  it('an open editor keeps its language until the texts of a new one are there', async () => {
    const { update, unmount } = await mount({
      locale: 'en',
      language: 'de',
      options: EDITOR,
    });
    expect(seen.contentLanguage).toBe('de');

    // The Language field is switched to Italian, whose file is slow.
    let arrive!: () => void;
    load.mockImplementationOnce(
      () => new Promise((resolve) => (arrive = () => resolve(FILES.it))),
    );
    await update({ locale: 'en', language: 'it', options: EDITOR });
    expect(seen.status).toBe('ready');
    // Numbers and note of a calculation made now are both German.
    expect(seen.contentLanguage).toBe('de');
    expect(note(seen.contentLanguage)).toBe('1 übersprungen');

    await act(async () => arrive());
    expect(seen.contentLanguage).toBe('it');
    expect(note(seen.contentLanguage)).toBe('1 ignorate');
    await unmount();
  });

  it('an open editor keeps its language while the new texts cannot be loaded', async () => {
    const { update, unmount } = await mount({
      locale: 'en',
      language: 'de',
      options: EDITOR,
    });
    offline.add('it');
    await update({ locale: 'en', language: 'it', options: EDITOR });
    expect(seen.status).toBe('ready');
    expect(seen.contentLanguage).toBe('de');

    offline.clear();
    await act(async () => vi.advanceTimersByTimeAsync(RETRY_AFTER));
    expect(seen.contentLanguage).toBe('it');
    await unmount();
  });

  it('a view has the language of the page at once and loads its texts behind', async () => {
    const { unmount } = await mount({ locale: 'en', language: 'de' });
    expect(seen.contentLanguage).toBe('de');
    expect(load).toHaveBeenCalledTimes(1);
    expect(note('de')).toBe('1 übersprungen');
    await unmount();
  });

  it('a view of a page that needs no text loads nothing', async () => {
    const { unmount } = await mount({
      locale: 'en',
      language: 'de',
      options: { load: false },
    });
    expect(seen.contentLanguage).toBe('de');
    expect(load).not.toHaveBeenCalled();
    await unmount();
  });

  it('stops trying when it is gone', async () => {
    offline.add('de');
    const { unmount } = await mount({
      locale: 'en',
      language: 'de',
      options: EDITOR,
    });
    await unmount();
    await vi.advanceTimersByTimeAsync(RETRY_AFTER * 3);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
