/**
 * OVERRIDE toc-node-static.tsx
 * REASON: The entries of the table of contents are links to the anchors of
 *   their headings (`#<block id>`, see the `heading-node-static.tsx` shadow)
 *   instead of buttons (headings without an id keep the button), so people can copy and share a link to a section, and
 *   clicking an entry shows its anchor in the URL. Port of option A of
 *   https://github.com/plone/aurora/pull/528 until Aurora settles on an
 *   anchor scheme; remove this shadow once it does.
 * FILE: https://github.com/plone/aurora/blob/plone-plate-1.0.0-alpha.36/packages/plate/components/ui/toc-node-static.tsx
 * FILE VERSION: @plone/plate 1.0.0-alpha.36
 * DATE: 2026-12-10
 * DEVELOPER: @sneridagh
 * TICKET: https://gitlab.kitconcept.io/kitconcept/distribution-kitconcept-intranet/-/work_items/888
 * CHANGELOG:
 *  - Render the entries of headings with an id as links to `#<block id>`,
 *    and show the anchor in the URL on click, without adding a history
 *    entry @sneridagh
 *  - Move the click handler out of the render, shared by links and buttons
 *  - Loop over the headings instead of `Array.from` with a callback that
 *    returns nothing (lint) @sneridagh
 *  - Key the entries by their path, so headings with the same title or the
 *    same id don't get duplicate React keys @sneridagh
 *  - Remove the highlight overlay left on the heading after a click, since
 *    the editor no longer highlights it either @iFlameing
 *
 */
import type { MouseEvent } from 'react';
import type { SlateEditor, TElement } from 'platejs';
import type { SlateElementProps } from 'platejs/static';

import { type Heading, BaseTocPlugin, isHeading } from '@platejs/toc';
import { NodeApi } from 'platejs';
import { SlateElement } from 'platejs/static';

import { BlockInnerContainer } from './block-inner-container';

export function TocElementStatic(props: SlateElementProps) {
  const { editor } = props;
  const headingList = getHeadingList(editor);

  return (
    <SlateElement {...props}>
      <BlockInnerContainer>
        <div>
          {headingList.length > 0 ? (
            headingList.map(
              (item) =>
                // START CUSTOMIZATION
                // A heading with an id gets a link to its anchor; one without
                // (as in some imported content) keeps the button.
                item.id ? (
                  <a
                    key={item.path.join('-')}
                    href={`#${item.id}`}
                    className="block-toc__item"
                    data-depth={item.depth}
                    onClick={(event) => jumpToHeading(item, event)}
                  >
                    {item.title}
                  </a>
                ) : (
                  <button
                    key={item.path.join('-')}
                    type="button"
                    className="block-toc__item"
                    data-depth={item.depth}
                    onClick={(event) => jumpToHeading(item, event)}
                  >
                    {item.title}
                  </button>
                ),
              // END CUSTOMIZATION
            )
          ) : (
            <div className="block-toc__empty">
              Create a heading to display the table of contents.
            </div>
          )}
        </div>
        {props.children}
      </BlockInnerContainer>
    </SlateElement>
  );
}

// START CUSTOMIZATION
// This handler mocks the behaviour inside the edit view, since the heading
// highlighting is coupled to the editor.
const jumpToHeading = (item: Heading, event: MouseEvent<HTMLElement>) => {
  // Opening the link in a new tab or window stays native.
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  const el = document.querySelector<HTMLElement>(
    `[data-block-id="${item.id}"]`,
  );
  if (!el) return;
  event.preventDefault();
  // Shows the anchor in the URL, only if a heading renders it (the document
  // title does not). Replaces the entry instead of pushing one, so clicking
  // through the contents does not fill the history, and keeps the router's
  // state.
  if (item.id && document.getElementById(item.id)) {
    window.history.replaceState(window.history.state, '', `#${item.id}`);
  }
  // END CUSTOMIZATION
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  // START CUSTOMIZATION
  // No highlight overlay on the heading: the editor's `flashTarget` shows
  // nothing either, so this would leave a highlight edit mode doesn't have.
  // END CUSTOMIZATION
};

const headingDepth: Record<string, number> = {
  h1: 1,
  h2: 2,
  h3: 3,
  h4: 4,
  h5: 5,
  h6: 6,
};

const getHeadingList = (editor?: SlateEditor) => {
  if (!editor) return [];

  const options = editor.getOptions(BaseTocPlugin);

  if (options.queryHeading) {
    return options.queryHeading(editor);
  }

  const headingList: Heading[] = [];

  const values = editor.api.nodes<TElement>({
    at: [],
    match: (n) => isHeading(n),
  });

  if (!values) return [];

  // START CUSTOMIZATION
  // A loop instead of `Array.from` with a callback that returns nothing,
  // which the lint rules of this repo reject.
  for (const [node, path] of values) {
    // END CUSTOMIZATION
    const { type } = node;
    const title = NodeApi.string(node);
    const depth = headingDepth[type];
    const id = node.id as string;

    if (title) {
      headingList.push({ id, depth, path, title, type });
    }
  }

  return headingList;
};
