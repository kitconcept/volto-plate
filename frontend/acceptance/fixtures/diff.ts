/**
 * Pages for the history diff tests.
 *
 * `wiki-diff.json` is a meeting record with three edits, each a new version
 * with a change note: text changes, a changed callout and a new list item,
 * and settings only (an alignment and a block type).
 */
import { expect, type Page } from '@playwright/test';

import { createWikiPage } from '../tests/content';
import { patchContent } from './csv';
import type { EditorNode } from './editor';
import { getStoredContent } from './pages';
import diffFixture from './wiki-diff.json';

/**
 * Creates the page of `wiki-diff.json` and applies its three edits, so it has
 * four versions (0 to 3).
 */
export async function createDiffPage(page: Page) {
  const { contentPath } = await createWikiPage(page, {
    contentId: diffFixture.id,
    contentTitle: diffFixture.title,
    transition: 'publish',
    bodyModifier: (body) => ({
      ...body,
      blocks: diffFixture.blocks,
      blocks_layout: diffFixture.blocks_layout,
    }),
  });
  for (const edit of diffFixture.edits) {
    await patchContent(page, contentPath, {
      blocks: edit.blocks,
      changeNote: edit.changeNote,
    });
  }
  return {
    contentPath,
    notes: diffFixture.edits.map((edit) => edit.changeNote),
  };
}

/** The `main` region with the value after the title. */
export const plateRegion = (title: string, value: EditorNode[]) => ({
  '@type': 'plate',
  value: [{ type: 'title', children: [{ text: title }] }, ...value],
});

/**
 * Creates a published wiki page holding `value` after the title. The page
 * keeps the blocks its layout lists, so it can be saved in the editor.
 */
export async function createPageWithValue(
  page: Page,
  {
    contentId,
    title,
    value,
  }: { contentId: string; title: string; value: EditorNode[] },
) {
  const { contentPath } = await createWikiPage(page, {
    contentId,
    contentTitle: title,
    transition: 'publish',
    bodyModifier: (body) => ({
      ...body,
      blocks: {
        ...(body.blocks as Record<string, unknown>),
        main: plateRegion(title, value),
      },
    }),
  });
  return contentPath;
}

/**
 * Stores `value` after the title as a new version of the page, with the
 * other blocks of the page as they are.
 */
export async function saveVersion(
  page: Page,
  contentPath: string,
  title: string,
  value: EditorNode[],
  changeNote: string,
) {
  const { blocks } = await getStoredContent(page, contentPath);
  await patchContent(page, contentPath, {
    blocks: { ...blocks, main: plateRegion(title, value) },
    changeNote,
  });
}

/** Opens the diff of two versions of the page. */
export async function openDiff(
  page: Page,
  contentPath: string,
  one: number,
  two: number,
  view: 'split' | 'unified',
) {
  await page.goto(`${contentPath}/diff?one=${one}&two=${two}&view=${view}`, {
    waitUntil: 'networkidle',
  });
  await expect(page.locator(`.plate-diff-${view}`)).toBeVisible();
}
