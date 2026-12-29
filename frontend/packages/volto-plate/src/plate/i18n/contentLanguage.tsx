/**
 * The content language: the language of the page, or the default language of
 * the site for a page without one. What a table calculation reads and writes
 * and the sorting of a table follow it, never the language of the interface,
 * so a page reads the same for every visitor.
 */
import * as React from 'react';
import { useSelector } from 'react-redux';

type Site = { 'plone.default_language'?: string };

/**
 * The content language for the `language` field of a page, which is a token
 * or an object with a `token`. `undefined` when neither the page nor the site
 * has a language.
 */
export function getContentLanguage(
  language: unknown,
  site?: Site,
): string | undefined {
  const token =
    typeof language === 'object' && language !== null
      ? (language as { token?: unknown }).token
      : language;
  return (
    (typeof token === 'string' && token) ||
    site?.['plone.default_language'] ||
    undefined
  );
}

/**
 * The content language of a page, with the site of the store. `language`
 * goes before the page's own: the language a translation is created in,
 * which the form of the new page doesn't have yet.
 */
export function usePageLanguage(
  content: { language?: unknown } | null | undefined,
  language?: unknown,
): string | undefined {
  const site = useSelector(
    (state: { site?: { data?: Site } }) => state.site?.data,
  );
  return getContentLanguage(
    getContentLanguage(language) ?? content?.language,
    site,
  );
}

/**
 * The language a translation is created in, from the state Volto gives the
 * add form of a translation (`translationOf` and `language`). `undefined`
 * for every other form.
 */
export function getTranslationLanguage(
  location: { state?: unknown } | null | undefined,
): string | undefined {
  const state = location?.state as
    | { translationOf?: unknown; language?: unknown }
    | null
    | undefined;
  return state?.translationOf ? getContentLanguage(state.language) : undefined;
}

const ContentLanguageContext = React.createContext<string | undefined>(
  undefined,
);

/** Gives the content language of the page to the blocks rendered in it. */
export const ContentLanguageProvider = ContentLanguageContext.Provider;

/** The content language of the page a block is rendered in. */
export const useContentLanguage = () =>
  React.useContext(ContentLanguageContext);
