import { expect, type Page } from '@playwright/test';

import { apiConfig, patchContent } from './csv';

/**
 * Makes `language` the default language of the site, which also offers the
 * `others`. The backend reset after the test undoes it.
 */
export async function setSiteLanguage(
  page: Page,
  language: string,
  others: string[] = ['en'],
) {
  const { apiURL, headers } = apiConfig();
  const response = await page.request.patch(
    `${apiURL}/@controlpanels/language`,
    {
      headers,
      data: {
        available_languages: [...new Set([language, ...others])],
        default_language: language,
      },
    },
  );
  expect(response.ok()).toBe(true);
}

/** Sets the language of a page. The site must offer it. */
export const setPageLanguage = (page: Page, path: string, language: string) =>
  patchContent(page, path, { language });

/** The language of the interface, whatever the site and the page have. */
export const useInterfaceLanguage = (page: Page, language: string) =>
  page.context().addCookies([
    {
      name: 'I18N_LANGUAGE',
      value: language,
      url: process.env.FRONTEND_URL || 'http://localhost:3000',
    },
  ]);
