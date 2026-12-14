import * as React from 'react';

import type { SlateEditor } from 'platejs';
import { getCommentKeyId, getCommentKeys } from '@platejs/comment';
import {
  createPlatePlugin,
  useEditorRef,
  useEditorSelector,
  usePluginOptions,
} from 'platejs/react';

import { usePlatePlugins } from '@plone/plate/components/editor/plate-plugins-context';
import { commentPlugin } from '@plone/plate/components/editor/plugins/comment-kit';
import type { TDiscussion } from '@plone/plate/components/editor/plugins/discussion-kit';

// A comment thread whose text was removed shows under the comment icon of
// the block the text was in, recorded on the discussion in edit mode.
type DiscussionBlock = { blockId?: string };
type DetachedDiscussion = TDiscussion & DiscussionBlock;
type Anchors = [string, DiscussionBlock][];
// Keyed by block id, which, unlike the block's index, a block keeps when
// blocks are added or removed before it.
type DetachedByBlock = Record<string, string>;

// Typing and selection changes can't add or remove a comment mark.
const IGNORED_OPERATIONS = new Set(['insert_text', 'set_selection']);

const structureVersions = new WeakMap<object, number>();

// Edit mode publishes the ids of the threads to show per block id.
export const detachedDiscussionPlugin = createPlatePlugin({
  key: 'detachedDiscussion',
  options: { byBlock: null as DetachedByBlock | null },
}).overrideEditor(({ editor, tf: { apply } }) => ({
  transforms: {
    apply(operation) {
      if (!IGNORED_OPERATIONS.has(operation.type)) {
        structureVersions.set(editor, (structureVersions.get(editor) ?? 0) + 1);
      }

      apply(operation);
    },
  },
}));

// The threads that still have a comment mark, with the block it is in.
const getAnchors = (editor: SlateEditor): Anchors => {
  const anchors = new Map<string, DiscussionBlock>();

  for (const [node, path] of editor
    .getApi(commentPlugin)
    .comment.nodes({ at: [] })) {
    getCommentKeys(node).forEach((key) => {
      const id = getCommentKeyId(key);

      if (!anchors.has(id)) {
        anchors.set(id, {
          blockId: editor.children[path[0]]?.id as string | undefined,
        });
      }
    });
  }

  return [...anchors];
};

// Threads of suggestions carry no `documentContent`.
const isCommentThread = (discussion: TDiscussion) =>
  discussion.documentContent != null;

// Threads without a recorded block stay hidden, as before. So do threads whose
// block was deleted: no block renders with that id.
const getDetachedByBlock = (
  anchors: Anchors,
  discussions: DetachedDiscussion[],
): DetachedByBlock => {
  const anchoredIds = new Set(anchors.map(([id]) => id));
  const byBlock: DetachedByBlock = {};

  discussions.forEach((discussion) => {
    const { blockId, id } = discussion;

    if (!blockId || !isCommentThread(discussion) || anchoredIds.has(id)) return;

    // Add the thread id to its block's ids, one per line.
    byBlock[blockId] = byBlock[blockId] ? `${byBlock[blockId]}\n${id}` : id;
  });

  return byBlock;
};

// The view-mode document doesn't change: all blocks share one result.
const viewCache = new WeakMap<
  object,
  { byBlock: DetachedByBlock; discussions: TDiscussion[] }
>();

const getViewDetachedByBlock = (
  editor: SlateEditor,
  discussions: TDiscussion[],
) => {
  const cached = viewCache.get(editor);

  if (cached?.discussions === discussions) return cached.byBlock;

  const byBlock = getDetachedByBlock(getAnchors(editor), discussions);

  viewCache.set(editor, { byBlock, discussions });

  return byBlock;
};

export function DetachedDiscussionsTracker() {
  const editor = useEditorRef();
  const { discussions, setDiscussions } = usePlatePlugins();
  const cached = React.useRef<{ anchors: string; version: number } | null>(
    null,
  );
  // Serialized, so it only changes when a comment mark does. Recomputed only
  // after an operation that can change one.
  const serializedAnchors = useEditorSelector((editor) => {
    const version = structureVersions.get(editor) ?? 0;

    if (cached.current?.version !== version) {
      cached.current = {
        anchors: JSON.stringify(getAnchors(editor)),
        version,
      };
    }

    return cached.current.anchors;
  }, []);
  const anchors = React.useMemo(
    () => JSON.parse(serializedAnchors) as Anchors,
    [serializedAnchors],
  );
  const previousAnchors = React.useRef<Map<string, DiscussionBlock> | null>(
    null,
  );

  // When a thread's comment mark disappears, record on the discussion the
  // block it was in, so it is saved and keeps showing there. The first run
  // only stores the loaded marks to compare against; runs for a change of the
  // discussions alone find no mark removed.
  React.useEffect(() => {
    const current = new Map(anchors);
    const previous = previousAnchors.current;

    previousAnchors.current = current;

    if (!previous) return;

    const removed = new Map(
      [...previous].filter(
        ([id]) =>
          !current.has(id) &&
          discussions.some((discussion) => discussion.id === id),
      ),
    );

    if (removed.size === 0) return;

    setDiscussions((value) =>
      value.map((discussion) =>
        removed.has(discussion.id)
          ? { ...discussion, ...removed.get(discussion.id) }
          : discussion,
      ),
    );
  }, [anchors, discussions, setDiscussions]);

  // Publish which detached threads each block shows, for
  // `useBlockDetachedDiscussions`.
  React.useEffect(() => {
    editor.setOption(
      detachedDiscussionPlugin,
      'byBlock',
      getDetachedByBlock(anchors, discussions),
    );
  }, [anchors, discussions, editor]);

  return null;
}

// The detached threads the block with `blockId` shows under its comment icon.
export const useBlockDetachedDiscussions = (
  blockId: string | undefined,
): TDiscussion[] => {
  const editor = useEditorRef();
  const { discussions } = usePlatePlugins();
  // The ids string, so the block only re-renders when its own threads change.
  // `null` when nothing is published: view mode, without the tracker.
  const published = usePluginOptions(detachedDiscussionPlugin, ({ byBlock }) =>
    byBlock ? (blockId && byBlock[blockId]) || '' : null,
  );
  const ids =
    published ??
    (blockId && getViewDetachedByBlock(editor, discussions)[blockId]);

  // Same shape as `useResolvedDiscussion`, which turns `createdAt` into a Date.
  return React.useMemo(() => {
    if (!ids) return [];

    const detachedIds = new Set(ids.split('\n'));

    return discussions
      .filter((discussion) => detachedIds.has(discussion.id))
      .map((discussion) => ({
        ...discussion,
        createdAt: new Date(discussion.createdAt),
      }));
  }, [discussions, ids]);
};
