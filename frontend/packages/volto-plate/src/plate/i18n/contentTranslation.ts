/**
 * The translation the editor and the renderer get: react-intl's `intl`
 * adapted to the `t` of `@plone/plate`, which also answers in the content
 * language.
 *
 * A text that is stored in the document, such as the note about skipped
 * cells of a table calculation, is asked with the `lng` option. An `intl`
 * object has the messages of the language of the interface only, so the
 * messages of the content language are loaded, once per language, when the
 * two differ.
 */
import * as React from 'react';
import { createIntl } from 'react-intl';
import {
  translationFromIntl,
  type TranslateFunction,
} from '@plone/plate/components/editor/plugins/i18n';

import { loadLocaleMessages, type Messages } from './localeMessages';

type Intl = Parameters<typeof translationFromIntl>[0];
type Load = (language: string) => Promise<Messages | null>;

/** `pt_BR`, `pt-br` and `pt-BR` are one language. */
const languageKey = (language: string) =>
  language.replace('_', '-').toLowerCase();

/** `de` for `de-at`. */
const baseLanguage = (language: string) => languageKey(language).split('-')[0];

// The source language of the texts: a text without a translation is English.
const SOURCE_LANGUAGE = 'en';

type ContentMessages = {
  /** The texts the language has, those of its region first. */
  messages: Messages;
  t: TranslateFunction;
};

// The messages of a language, or `null` for a language the site has no
// messages for: its texts are in the language of the interface.
const translations = new Map<string, ContentMessages | null>();
const loading = new Map<string, Promise<void>>();

const contentMessages = (
  language: string,
  messages: Messages,
): ContentMessages => ({
  messages,
  t: translationFromIntl(
    createIntl({
      locale: language.replace('_', '-'),
      messages,
      onError: () => {},
    }),
  ).t,
});

/** `messages` with the texts of `base` wherever it has none itself. */
const withBase = (messages: Messages, base: Messages | null): Messages => {
  const merged = { ...base };
  for (const [id, text] of Object.entries(messages)) {
    if (text) merged[id] = text;
  }
  return merged;
};

/**
 * Loads the messages of the language: those of its region (`de_AT`) where
 * the site has them, and those of the language itself (`de`) for every text
 * the region has none for.
 *
 * Rejects when a file could not be loaded. A failure is not remembered, so
 * the next call tries again.
 */
export function loadContentMessages(
  language: string,
  load: Load = loadLocaleMessages,
): Promise<void> {
  const key = languageKey(language);
  if (translations.has(key)) return Promise.resolve();
  let promise = loading.get(key);
  if (!promise) {
    const base = baseLanguage(language);
    promise = (
      base === key
        ? load(language)
        : Promise.all([load(language), load(base)]).then(([regional, whole]) =>
            regional ? withBase(regional, whole) : whole,
          )
    )
      .then((messages) => {
        translations.set(key, messages && contentMessages(language, messages));
      })
      .finally(() => loading.delete(key));
    loading.set(key, promise);
  }
  return promise;
}

/** Forgets the loaded messages. For tests. */
export function resetContentMessages() {
  translations.clear();
  loading.clear();
}

const isInterfaceLanguage = (intl: Intl, language: string) =>
  languageKey(language) === languageKey(intl.locale);

/** Whether a text in `language` can be answered now. */
export const hasContentMessages = (
  intl: Intl | undefined,
  language: string | undefined,
) =>
  !intl ||
  !language ||
  isInterfaceLanguage(intl, language) ||
  translations.has(languageKey(language));

/**
 * The `t` and the language of the interface. A call with a `lng` other than
 * the language of the interface is answered from the loaded messages of that
 * language: for each text, the one of the region, else the one of the
 * language, else the one of the interface. An English text is the source
 * text, which needs no message.
 */
export function contentTranslation(intl: Intl) {
  const translation = translationFromIntl(intl);
  const t: TranslateFunction = (key, options) => {
    const lng = options?.lng;
    const content =
      lng && !isInterfaceLanguage(intl, lng)
        ? translations.get(languageKey(lng))
        : undefined;
    const answers =
      content &&
      (content.messages[key] || baseLanguage(lng!) === SOURCE_LANGUAGE);
    return (answers ? content.t : translation.t)(key, options);
  };
  return { t, language: translation.language };
}

/** How long to wait before the messages are asked for again. */
export const RETRY_AFTER = 3000;
/** After this many failures, trying again soon is given up. */
export const RETRIES = 3;
/** How long to wait then. */
export const RETRY_LATER = 30000;

/**
 * `contentTranslation` for a component, with the content language to give
 * to the editor or the renderer.
 *
 * - A view (`follow: 'page'`) always has the language of the page and never
 *   waits.
 * - An editor (`follow: 'loaded'`) opens at once with the language of the
 *   page, unless `wait` is set: then it opens when the texts of that
 *   language are there. `wait` is for a page that already has text in its
 *   language to keep right, a table that calculates.
 * - After a change of the language, an open editor keeps the one before
 *   until the new texts are there, so the numbers and the note of a
 *   calculation are never in two languages.
 * - `status` is `loading` or `failed` while an editor waits. `failures` is
 *   how often the texts could not be loaded. They are asked for again every
 *   `RETRY_AFTER` milliseconds, and every `RETRY_LATER` after `RETRIES`
 *   failures.
 * - With `load: false` nothing is loaded: for a page that needs no text in
 *   its language.
 */
export function useContentTranslation(
  intl: Intl | undefined,
  wanted: string | undefined,
  {
    load = true,
    follow = 'page',
    wait = false,
  }: { load?: boolean; follow?: 'page' | 'loaded'; wait?: boolean } = {},
) {
  // Whether to wait is decided once, by the document the editor opens with.
  const [opensAtOnce] = React.useState(
    () => !wait || hasContentMessages(intl, wanted),
  );
  const [answered, setAnswered] = React.useState(() =>
    opensAtOnce ? wanted : undefined,
  );
  const [opened, setOpened] = React.useState(opensAtOnce);
  // The failed tries belong to one language: another language starts anew.
  const [tries, setTries] = React.useState({
    language: wanted,
    failures: 0,
    attempt: 0,
  });
  const { failures, attempt } =
    tries.language === wanted ? tries : { failures: 0, attempt: 0 };
  const succeeded = () =>
    setTries((last) =>
      last.language === wanted && last.failures + last.attempt === 0
        ? last
        : { language: wanted, failures: 0, attempt: 0 },
    );

  React.useEffect(() => {
    if (hasContentMessages(intl, wanted)) {
      setAnswered(wanted);
      setOpened(true);
      succeeded();
      return;
    }
    if (!load || !wanted) return;
    let current = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    loadContentMessages(wanted).then(
      () => {
        if (!current) return;
        setAnswered(wanted);
        setOpened(true);
        succeeded();
      },
      () => {
        if (!current) return;
        setTries({ language: wanted, failures: failures + 1, attempt });
        retry = setTimeout(
          () =>
            setTries((last) =>
              last.language === wanted
                ? { ...last, attempt: last.attempt + 1 }
                : last,
            ),
          failures + 1 < RETRIES ? RETRY_AFTER : RETRY_LATER,
        );
      },
    );
    return () => {
      current = false;
      if (retry) clearTimeout(retry);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, intl?.locale, load, attempt]);

  const translation = React.useMemo(
    () => (intl ? contentTranslation(intl) : undefined),
    [intl],
  );
  return {
    t: translation?.t,
    language: translation?.language,
    contentLanguage: follow === 'loaded' ? answered : wanted,
    status: opened
      ? ('ready' as const)
      : failures > 0
        ? ('failed' as const)
        : ('loading' as const),
    failures,
  };
}
