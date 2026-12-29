/**
 * How two versions of a page are compared: the options of `computeDiff`.
 */
import type { ComputeDiffOptions } from '@platejs/diff';
import type { TElement, TText } from 'platejs';

import { withoutCommentChanges } from './discussionMarks';
import { withWidthContext } from './messages';

// Inline element types of the wiki kit.
const INLINE_TYPES = new Set(['a', 'link', 'mention', 'date']);
export const isInline = (node: TElement | TText) =>
  'type' in node && INLINE_TYPES.has(node.type as string);

export const diffOptions: Partial<ComputeDiffOptions> = {
  isInline,
  // The editor gives a node without an id one on save; an id is not content
  // and must not read as a change.
  ignoreProps: ['id'],
  getUpdateProps: (node, properties, newProperties) => {
    // The mark of a comment is no change, alone or next to another one.
    const changed = withoutCommentChanges(properties, newProperties);
    if (!changed) return {};
    // A table's step and custom width read as one width.
    return withWidthContext(
      node as unknown as Record<string, unknown>,
      changed.properties,
      changed.newProperties,
    );
  },
};
