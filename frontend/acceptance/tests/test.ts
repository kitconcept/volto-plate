import { expect, test as base } from '@playwright/test';

import { setup, teardown } from './reset-fixture';

type TestFixtures = {
  resetBackend: void;
  contentLanguageGiven: void;
};

export const test = base.extend<TestFixtures>({
  resetBackend: [
    async ({ page, request }, use) => {
      await teardown(request);
      await setup(request);

      try {
        await use();
      } finally {
        // Close the live page before resetting the backend so teardown does
        // not trigger refresh noise that obscures the real test failure.
        await page.close().catch(() => {});
        await teardown(request);
      }
    },
    { auto: true },
  ],
  // `@plone/plate` warns when a table calculates or sorts and its editor or
  // renderer was not given the content language. It warns in development
  // only, so this check does something on the development server and nothing
  // on a production build, which is what CI runs. The check that counts is
  // the unit test `plate/i18n/contentLanguage.test.tsx`.
  contentLanguageGiven: [
    async ({ page }, use) => {
      const warnings: string[] = [];
      page.on('console', (message) => {
        if (message.text().includes('`contentLanguage` prop')) {
          warnings.push(message.text());
        }
      });
      await use();
      expect(warnings).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
