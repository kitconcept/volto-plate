/**
 * Diff of two versions of a Wiki Page (Plate content stored in
 * the `main` region, or the legacy `blocks.__somersault__`), rendered with
 * Plate itself.
 *
 * `computeDiff` (from `@platejs/diff`) returns the *new* document with the
 * changed nodes annotated (`diff`, `diffOperation`); deleted nodes are kept
 * in place and marked. `expandDiffToWords` extends its character-precise
 * text marks to whole words, `DiffPlugin` turns the annotations into markup.
 *
 * - unified: one renderer showing insertions and deletions inline.
 * - split: one row per top-level node, the left cell shows the node without
 *   insertions, the right cell without deletions; added/removed nodes get an
 *   empty slot on the other side.
 */
import React, { useMemo } from 'react';
import { useIntl } from 'react-intl';
import { computeDiff } from '@platejs/diff';
import type { Descendant, TElement, TText, Value } from 'platejs';
import { PlateController, PlateRenderer } from '@plone/plate/components/editor';
import { applyBlockWidthDefaultsInValue } from '@plone/plate/components/editor/plugins/block-width-plugin';
import { TableViewProvider } from '@plone/plate/components/editor/plugins/table/table-view-context';
import wikiEditorRenderer from '../../plate/presets/wiki-renderer';
import { PlatePluginsProvider } from '../../plate/context/PlatePluginsProvider';
import { getPlateRegion, hasPlateRegion } from '../../helpers/plateRegion';
import {
  ContentLanguageProvider,
  usePageLanguage,
} from '../../plate/i18n/contentLanguage';
import { DiffPlugin } from './DiffPlugin';
import { diffOptions, isInline } from './diffOptions';
import { mergeLinkChanges, splitLinkPairs } from './linkChanges';
import { messages } from './messages';
import { olderSide } from './olderSide';
import { withStoredDefaults } from './storedDefaults';
import { storedValue } from './storedValue';
import { expandDiffToWords } from './wholeWords';
import './plate-diff.css';

const editorConfig = {
  ...wikiEditorRenderer,
  plugins: [...wikiEditorRenderer.plugins, DiffPlugin],
};

type Content = {
  language?: unknown;
  blocks?: Record<string, { value?: Value }>;
};

// Every top-level block carries what the editor writes on load (block width,
// no list start of 1), so content stored by code diffs like content saved in
// the editor.
const getValue = (content?: Content): Value =>
  withStoredDefaults(
    storedValue(
      getPlateRegion<{ value?: Value }>(content?.blocks)?.value ?? [],
    ),
    applyBlockWidthDefaultsInValue,
  );

export const hasPlateContent = (content?: Content): boolean =>
  hasPlateRegion(content?.blocks);

const opType = (node: Descendant) =>
  (node as TElement & { diffOperation?: { type: string } }).diffOperation?.type;

const nodeText = (node: Descendant): string =>
  'text' in node
    ? (node as TText).text
    : ((node as TElement).children ?? []).map(nodeText).join('');

const hasInlineElements = (node: Descendant): boolean =>
  !('text' in node) &&
  ((node as TElement).children ?? []).some(
    (child) => !('text' in child) || hasInlineElements(child),
  );

/**
 * An added or removed paragraph without any text or inline element is
 * spacing, not content; showing it as an empty coloured box only confuses.
 */
const isEmptyChange = (node: Descendant): boolean => {
  const type = opType(node);
  if (type !== 'insert' && type !== 'delete') return false;
  if ('text' in node) return false;
  const element = node as TElement;
  if (element.type !== 'p') return false;
  return nodeText(element).trim() === '' && !hasInlineElements(element);
};

type Props = {
  one?: Content;
  two?: Content;
  view: 'split' | 'unified';
};

/** Renders nodes of a version, whose language is the content language. */
const Renderer = ({
  id,
  value,
  language,
}: {
  id: string;
  value: Descendant[];
  language: string | undefined;
}) => (
  <ContentLanguageProvider value={language}>
    <PlateRenderer
      editorConfig={{ ...editorConfig, id }}
      value={value as Value}
      contentLanguage={language}
      className="typeset"
    />
  </ContentLanguageProvider>
);

const WikiPageDiff = ({ one, two, view }: Props) => {
  const intl = useIntl();
  // The older side is in the language of the older version, the newer side
  // and the unified view in the language of the newer one.
  const languageOne = usePageLanguage(one);
  const languageTwo = usePageLanguage(two);
  const diffValue = useMemo(
    () =>
      // computeDiff marks single characters; show whole words instead. A
      // link whose target changed comes back as removed + added; show it as
      // one changed link with the old and the new target.
      splitLinkPairs(
        expandDiffToWords(
          mergeLinkChanges(
            computeDiff(getValue(one), getValue(two), diffOptions),
            { isInline },
          ),
        ),
      ).filter((node) => !isEmptyChange(node)),
    [one, two],
  );

  return (
    <PlateController>
      {/* No sorting or filtering: a diff shows the stored order. */}
      <TableViewProvider interactive={false}>
        <PlatePluginsProvider
          initialDiscussions={[]}
          initialUsers={{}}
          readOnly
        >
          {view === 'unified' ? (
            <div className="plate-diff plate-diff-unified">
              <Renderer
                id="plate-diff-unified"
                value={diffValue}
                language={languageTwo}
              />
            </div>
          ) : (
            <div className="plate-diff plate-diff-split">
              {diffValue.map((node, i) => {
                const type = opType(node);
                // A moved block is in the list twice with its id, as
                // removed and as added.
                const key = `${(node as TElement).id ?? ''}:${i}`;
                return (
                  <React.Fragment key={key}>
                    <div className="plate-diff-cell plate-diff-left">
                      {type === 'insert' ? (
                        <div className="plate-diff-empty">
                          {intl.formatMessage(messages.notInThisVersion)}
                        </div>
                      ) : (
                        // The older version's properties.
                        <Renderer
                          id={`plate-diff-left-${i}`}
                          value={[olderSide(node)]}
                          language={languageOne}
                        />
                      )}
                    </div>
                    <div className="plate-diff-cell plate-diff-right">
                      {type === 'delete' ? (
                        <div className="plate-diff-empty">
                          {intl.formatMessage(messages.removedInThisVersion)}
                        </div>
                      ) : (
                        <Renderer
                          id={`plate-diff-right-${i}`}
                          value={[node]}
                          language={languageTwo}
                        />
                      )}
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </PlatePluginsProvider>
      </TableViewProvider>
    </PlateController>
  );
};

export default WikiPageDiff;
