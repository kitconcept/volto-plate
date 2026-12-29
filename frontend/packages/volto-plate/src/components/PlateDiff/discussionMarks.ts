/**
 * Keeps the marks of comments out of the comparison of two versions.
 *
 * A comment marks the text it is about (`comment`, `comment_<id>`). The mark
 * is not content: a version that differs from the one before only by a
 * comment shows no change. It stays in the document, so the diff shows
 * commented text highlighted, like the page view.
 *
 * The marks of suggestions are compared like any other mark: accepting or
 * rejecting a suggestion changes what the page says.
 */
const COMMENT_KEY = /^comment(_|$)/;

type Properties = Record<string, unknown>;

const withoutCommentKeys = (properties: Properties): Properties =>
  Object.fromEntries(
    Object.entries(properties).filter(([key]) => !COMMENT_KEY.test(key)),
  );

/**
 * The changed properties of a node without the marks of comments, or `null`
 * when nothing else changed. For `getUpdateProps` of `computeDiff`, which
 * gives the properties that differ, before and after.
 */
export function withoutCommentChanges(
  properties: Properties,
  newProperties: Properties,
): { properties: Properties; newProperties: Properties } | null {
  const before = withoutCommentKeys(properties);
  const after = withoutCommentKeys(newProperties);
  return Object.keys(before).length + Object.keys(after).length === 0
    ? null
    : { properties: before, newProperties: after };
}
