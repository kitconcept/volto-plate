/**
 * The messages of a language other than the one of the interface, loaded the
 * way Volto loads the messages of a language the visitor switches to: one
 * file per language, with the texts of Volto and of every add-on.
 */
import { toGettextLang } from '@plone/volto/helpers/Utils/Utils';

export type Messages = Record<string, string>;

/** Whether the import failed because there is no such file. */
const isMissingFile = (error: unknown) =>
  (error as { code?: string } | null)?.code === 'MODULE_NOT_FOUND' ||
  /Cannot find module/.test(String((error as Error | null)?.message));

/**
 * The messages of the language, or `null` when the site has no file for it.
 * Rejects when the file could not be loaded, which another try can mend.
 */
export const loadLocaleMessages = (
  language: string,
): Promise<Messages | null> =>
  import(
    /* @vite-ignore */ '@root/../locales/' + toGettextLang(language) + '.json'
  ).then(
    (locale) => locale.default as Messages,
    (error: unknown) => {
      if (isMissingFile(error)) return null;
      throw error;
    },
  );
