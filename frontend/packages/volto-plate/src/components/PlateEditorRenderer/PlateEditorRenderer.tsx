import * as React from 'react';

import { useIntl } from 'react-intl';

import type { Content } from '@plone/types';
import { flattenToAppURL } from '@plone/volto/helpers/Url/Url';
import {
  PlateController,
  PlateRenderer,
  type Value,
} from '@plone/plate/components/editor';
import { hasTableCalculation } from '@plone/plate/components/editor/plugins/table/table-calc';
import wikiEditorRenderer from '../../plate/presets/wiki-renderer';
import { getPlateRegion, isSameRegion } from '../../helpers/plateRegion';
import {
  normalizeDiscussions,
  normalizeUsers,
} from '../../plate/discussion-data';
import { PlatePluginsProvider } from '../../plate/context/PlatePluginsProvider';
import { InlineCommentsProvider } from '../../plate/context/InlineCommentsProvider';
import {
  ContentLanguageProvider,
  usePageLanguage,
} from '../../plate/i18n/contentLanguage';
import { useContentTranslation } from '../../plate/i18n/contentTranslation';
import MentionLinkTarget from './MentionLinkTarget';

type PlateEditorRendererProps = {
  content: Content;
};

type PlateRegion = {
  value?: Value;
  discussions?: Record<string, unknown>;
  users?: Record<string, { id: string; fullname?: string; portrait?: string }>;
};

const useIsomorphicLayoutEffect =
  typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;

/** The same address, as the backend gives it to the server and the browser. */
const isSameAddress = (a: string, b: string) =>
  flattenToAppURL(a) === flattenToAppURL(b);

const PlateEditorRenderer = ({ content }: PlateEditorRendererProps) => {
  const intl = useIntl();
  // Tables calculate and sort in the language of the page.
  const contentLanguage = usePageLanguage(
    content as { language?: unknown } | undefined,
  );
  // The `main` region, or the legacy `__somersault__` block of content not
  // migrated yet.
  const contentBlock = getPlateRegion<PlateRegion>(content.blocks);
  const [plateRegion, setPlateRegion] = React.useState<PlateRegion | null>(
    contentBlock ?? null,
  );
  // What the view shows: the content block, or the block of a later change
  // made in the view, such as a new comment.
  const shownRegion = React.useRef<PlateRegion | null>(contentBlock ?? null);
  // The view asks for a text in the content language only to calculate the footer
  // of a table again while a visitor filters it, so the texts are loaded
  // only for a page with such a table. The view does not wait for them.
  const calculates = React.useMemo(
    () => hasTableCalculation(plateRegion?.value),
    [plateRegion?.value],
  );
  const translation = useContentTranslation(intl, contentLanguage, {
    load: calculates,
  });
  const [revision, setRevision] = React.useState(0);
  const renderedValue = React.useRef<Value | undefined>(contentBlock?.value);
  const pendingScrollPosition = React.useRef<{ x: number; y: number } | null>(
    null,
  );
  const lastContentBlock = React.useRef(contentBlock);

  React.useEffect(() => {
    // State is already initialized from the first content block. Re-keying
    // the controller here on mount would discard and rebuild the whole tree.
    if (lastContentBlock.current === contentBlock) return;
    lastContentBlock.current = contentBlock;
    // Volto loads the content again in the browser after the server rendered
    // it. That gives a new object with the document the view shows already
    // (the backend may give addresses with another host), which needs no new
    // tree either: a new tree mounts every block again.
    const nextRegion = contentBlock ?? null;
    if (isSameRegion(shownRegion.current, nextRegion, isSameAddress)) return;
    shownRegion.current = nextRegion;
    setPlateRegion(nextRegion);
    renderedValue.current = contentBlock?.value;
    setRevision((current) => current + 1);
  }, [contentBlock]);

  const updateBlock = React.useCallback((block: Record<string, unknown>) => {
    const nextBlock = block as PlateRegion;
    const valueChanged =
      JSON.stringify(renderedValue.current) !== JSON.stringify(nextBlock.value);

    renderedValue.current = nextBlock.value;
    shownRegion.current = nextBlock;
    setPlateRegion(nextBlock);
    if (valueChanged) {
      pendingScrollPosition.current = { x: window.scrollX, y: window.scrollY };
      setRevision((current) => current + 1);
    }
  }, []);

  useIsomorphicLayoutEffect(() => {
    const position = pendingScrollPosition.current;
    if (!position) return;

    window.scrollTo(position.x, position.y);
    const animationFrame = requestAnimationFrame(() => {
      window.scrollTo(position.x, position.y);
      pendingScrollPosition.current = null;
    });

    return () => cancelAnimationFrame(animationFrame);
  }, [revision]);

  if (!plateRegion?.value) return null;

  const initialDiscussions = normalizeDiscussions(plateRegion?.discussions);
  const initialUsers = normalizeUsers(plateRegion?.users);

  const contentPath = flattenToAppURL(content['@id']);

  return (
    <InlineCommentsProvider
      contentPath={contentPath}
      initiallyLocked={!!(content as any).lock?.locked}
      onBlockChange={updateBlock}
    >
      <PlateController key={revision}>
        <PlatePluginsProvider
          initialDiscussions={initialDiscussions}
          initialUsers={initialUsers}
          readOnly
        >
          <MentionLinkTarget />
          <ContentLanguageProvider value={contentLanguage}>
            <PlateRenderer
              editorConfig={wikiEditorRenderer}
              value={plateRegion.value as Value}
              t={translation.t}
              language={translation.language}
              contentLanguage={contentLanguage}
              className="typeset"
            />
          </ContentLanguageProvider>
        </PlatePluginsProvider>
      </PlateController>
    </InlineCommentsProvider>
  );
};

export default PlateEditorRenderer;
