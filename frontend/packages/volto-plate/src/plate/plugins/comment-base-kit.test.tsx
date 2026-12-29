import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createPlatePlugin } from 'platejs/react';
import { describe, expect, it, vi } from 'vitest';

import { PlateController, PlateRenderer } from '@plone/plate/components/editor';
import { PlatePluginsProvider } from '@plone/plate/components/editor/plate-plugins-context';
import { BaseBasicBlocksKit } from '@plone/plate/components/editor/plugins/basic-blocks-base-kit';
import { BaseTableKit } from '@plone/plate/components/editor/plugins/table-base-kit';

import { BaseCommentKit } from './comment-base-kit';

// What the kit takes from Volto and from the add-on's configuration.
vi.mock('react-intl', () => ({
  defineMessages: <T,>(messages: T) => messages,
  useIntl: () => ({
    locale: 'en',
    formatMessage: (message: { defaultMessage: string }) =>
      message.defaultMessage,
  }),
}));
vi.mock('../../index', () => ({ messages: {} }));
vi.mock('../context/InlineCommentsProvider', () => ({
  useInlineComments: () => null,
}));

// The components of `@plone/plate` expect React in scope, as the application
// that compiles them gives it.
vi.stubGlobal('React', React);

const ROWS = 50;
const COLUMNS = 4;

const paragraph = (id: string, text: object) => ({
  type: 'p',
  id,
  children: [text],
});

const table = {
  type: 'table',
  id: 'table',
  children: Array.from({ length: ROWS }, (_, row) => ({
    type: 'tr',
    id: `r${row}`,
    children: Array.from({ length: COLUMNS }, (__, column) => ({
      type: row === 0 ? 'th' : 'td',
      id: `r${row}c${column}`,
      children: [paragraph(`r${row}c${column}p`, { text: `${row}/${column}` })],
    })),
  })),
};

const value = [
  paragraph('plain', { text: 'Plain' }),
  paragraph('discussed', {
    text: 'Discussed',
    comment: true,
    comment_thread1: true,
  }),
  table,
];

const discussion = {
  id: 'thread1',
  comments: [
    {
      id: 'comment1',
      contentRich: [{ type: 'p', children: [{ text: 'A remark' }] }],
      createdAt: new Date('2026-01-01T10:00:00Z'),
      discussionId: 'thread1',
      isEdited: false,
      userId: 'miriam',
    },
  ],
  createdAt: new Date('2026-01-01T10:00:00Z'),
  isResolved: false,
  userId: 'miriam',
  documentContent: 'Discussed',
};

/** Renders the page as the server does, and counts the path lookups. */
function renderView() {
  // The application replaces the discussion button of `@plone/plate` with
  // the one of this package. The original, rendered here, warns about the
  // `resolved` property of the replacement.
  const warnings = vi.spyOn(console, 'error').mockImplementation(() => {});
  let lookups = 0;
  const CountLookups = createPlatePlugin({
    key: 'countLookups',
  }).overrideEditor(({ api: { findPath } }) => ({
    api: {
      findPath(node, options) {
        lookups += 1;
        return findPath(node, options);
      },
    },
  }));
  const html = renderToStaticMarkup(
    <PlateController>
      <PlatePluginsProvider
        value={{
          currentUser: null,
          currentUserId: null,
          discussions: [discussion] as any,
          setDiscussions: () => {},
          users: { miriam: { id: 'miriam', name: 'Miriam Vogt' } } as any,
        }}
      >
        <PlateRenderer
          editorConfig={{
            readOnly: true,
            plugins: [
              ...BaseBasicBlocksKit,
              ...BaseTableKit,
              ...BaseCommentKit,
              CountLookups,
            ],
          }}
          value={value as any}
        />
      </PlatePluginsProvider>
    </PlateController>,
  );
  warnings.mockRestore();
  return { html, lookups };
}

describe('the discussions of the read-only view', () => {
  it('render without looking up the path of any element', () => {
    const { html, lookups } = renderView();
    expect(html).toContain(`${ROWS - 1}/${COLUMNS - 1}`);
    // One lookup searches the whole document, so one per element makes the
    // rendering time grow with the square of the size of the page.
    expect(lookups).toBe(0);
  });

  it('still give a commented block its discussion button', () => {
    const { html } = renderView();
    const blocks = html.slice(0, html.indexOf('data-slate-type="table"'));
    const [plain, discussed] = blocks.split('data-block-id="discussed"');
    expect(plain).toContain('Plain');
    expect(plain).not.toContain('<button');
    // The button with the number of comments, after the text.
    expect(discussed).toMatch(
      /Discussed.*<button[^>]*>.*<span[^>]*>1<\/span><\/button>/s,
    );
    expect(discussed.match(/<button/g)).toHaveLength(1);
  });
});
