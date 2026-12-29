import { describe, expect, it } from 'vitest';
import { computeDiff } from '@platejs/diff';
import type { Descendant, Value } from 'platejs';

import { diffOptions, isInline } from './diffOptions';
import { withoutCommentChanges } from './discussionMarks';
import { withWidthContext } from './messages';

type Leaf = { text: string; [key: string]: unknown };

const paragraph = (...children: object[]) => ({ type: 'p', id: 'p', children });

const diffOf = (one: object[], two: object[]) =>
  computeDiff(one as Value, two as Value, diffOptions);

// How the versions were compared before the marks of comments were left out.
const diffWithMarks = (one: object[], two: object[]) =>
  computeDiff(one as Value, two as Value, {
    isInline,
    ignoreProps: ['id'],
    getUpdateProps: (node, properties, newProperties) =>
      withWidthContext(
        node as unknown as Record<string, unknown>,
        properties,
        newProperties,
      ),
  });

const leaves = (nodes: Descendant[]) =>
  nodes.flatMap((node) => (node as unknown as { children: Leaf[] }).children);
const hasChange = (nodes: object[]) => JSON.stringify(nodes).includes('"diff"');

const plain = [paragraph({ text: 'Some words here' })];
const commented = [
  paragraph(
    { text: 'Some', comment: true, comment_one: true },
    { text: ' words here' },
  ),
];

describe('withoutCommentChanges', () => {
  it('is null when only marks of comments changed', () => {
    expect(
      withoutCommentChanges({}, { comment: true, comment_one: true }),
    ).toBeNull();
    expect(
      withoutCommentChanges({ comment: true, comment_draft: true }, {}),
    ).toBeNull();
  });

  it('keeps every other property, also the marks of suggestions', () => {
    expect(
      withoutCommentChanges(
        { comment_one: true, suggestion: true },
        { comment_two: true, bold: true, commentary: 'x' },
      ),
    ).toEqual({
      properties: { suggestion: true },
      newProperties: { bold: true, commentary: 'x' },
    });
  });
});

describe('a comment in the history diff', () => {
  it('shows as a change when its mark is compared', () => {
    expect(hasChange(diffWithMarks(plain, commented))).toBe(true);
  });

  it('alone is no change, and the commented text keeps its mark', () => {
    const added = diffOf(plain, commented);
    expect(hasChange(added)).toBe(false);
    expect(leaves(added)).toEqual([
      { text: 'Some', comment: true, comment_one: true },
      { text: ' words here' },
    ]);

    // Nor is a removed comment, a second one, or a draft.
    expect(hasChange(diffOf(commented, plain))).toBe(false);
    const twice = [
      paragraph(
        { text: 'So', comment: true, comment_one: true },
        { text: 'me', comment: true, comment_one: true, comment_two: true },
        { text: ' words', comment: true, comment_draft: true },
        { text: ' here' },
      ),
    ];
    expect(hasChange(diffOf(commented, twice))).toBe(false);
  });

  it('in a table cell is no change', () => {
    const table = (...cell: object[]) => [
      {
        type: 'table',
        children: [
          {
            type: 'tr',
            children: [{ type: 'td', children: [paragraph(...cell)] }],
          },
        ],
      },
    ];
    expect(
      hasChange(
        diffOf(
          table({ text: 'Cell one' }),
          table(
            { text: 'Cell', comment: true, comment_one: true },
            { text: ' one' },
          ),
        ),
      ),
    ).toBe(false);
  });

  it('next to a change of the text in the same word marks only that text', () => {
    const edited = [
      paragraph(
        { text: 'Someone', comment: true, comment_one: true },
        { text: ' words here' },
      ),
    ];
    const changed = leaves(diffOf(plain, edited)).filter((leaf) => leaf.diff);
    expect(changed).toHaveLength(1);
    expect(changed[0]).toMatchObject({
      text: 'one',
      comment: true,
      comment_one: true,
      diffOperation: { type: 'insert' },
    });
    // The rest of the word is commented and not changed.
    expect(leaves(diffOf(plain, edited))[0]).toEqual({
      text: 'Some',
      comment: true,
      comment_one: true,
    });
  });

  it('next to a change of the formatting says only the formatting', () => {
    const bold = [
      paragraph(
        { text: 'Some', bold: true, comment: true, comment_one: true },
        { text: ' words here' },
      ),
    ];
    const [changed] = leaves(diffOf(plain, bold)).filter((leaf) => leaf.diff);
    expect(changed).toMatchObject({ text: 'Some', bold: true, comment: true });
    expect(changed.diffOperation).toEqual({
      type: 'update',
      properties: {},
      newProperties: { bold: true },
    });
  });
});

describe('a suggestion in the history diff is compared as before', () => {
  const insertion = {
    text: 'more ',
    suggestion: true,
    suggestion_s1: { id: 's1', type: 'insert', userId: 'miriam' },
  };
  const removal = {
    text: 'words',
    suggestion: true,
    suggestion_s2: { id: 's2', type: 'remove', userId: 'miriam' },
  };
  const pending = [
    paragraph({ text: 'Some ' }, insertion, { text: 'words here' }),
  ];
  const accepted = [paragraph({ text: 'Some more words here' })];
  const toRemove = [paragraph({ text: 'Some ' }, removal, { text: ' here' })];

  it.each([
    ['accepting a suggested insertion', pending, accepted],
    ['adding a removal suggestion', plain, toRemove],
    ['rejecting a removal suggestion', toRemove, plain],
    ['a pending suggested insertion', plain, pending],
  ])('%s', (_name, one, two) => {
    const result = diffOf(one, two);
    expect(result).toEqual(diffWithMarks(one, two));
    expect(hasChange(result)).toBe(true);
  });

  it('shows an accepted insertion and a removal suggestion as an update, with their marks', () => {
    const [acceptedLeaf] = leaves(diffOf(pending, accepted)).filter(
      (leaf) => leaf.diff,
    );
    expect(acceptedLeaf).toMatchObject({
      text: 'more ',
      diffOperation: { type: 'update' },
    });
    const [removalLeaf] = leaves(diffOf(plain, toRemove)).filter(
      (leaf) => leaf.diff,
    );
    expect(removalLeaf).toMatchObject({
      text: 'words',
      suggestion: true,
      diffOperation: { type: 'update' },
    });
    // The text of a pending insertion is added, and keeps its mark.
    const [pendingLeaf] = leaves(diffOf(plain, pending)).filter(
      (leaf) => leaf.diff,
    );
    expect(pendingLeaf).toMatchObject({
      text: 'more ',
      suggestion: true,
      diffOperation: { type: 'insert' },
    });
  });
});
