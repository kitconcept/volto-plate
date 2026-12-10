/**
 * OVERRIDE heading-node-static.tsx
 * REASON: Headings render their block id as their `id`, so the table of
 *   contents can link to them with a URL fragment (`#<block id>`) that people
 *   can share. Plate's block ids are random nanoids: they cannot clash with the
 *   ids of the layout (`#main`, …), they stay unique when a page renders more
 *   than one document, and links survive when a heading is retitled. Port of
 *   option A of https://github.com/plone/aurora/pull/528 until Aurora settles
 *   on an anchor scheme; remove this shadow once it does.
 * FILE: https://github.com/plone/aurora/blob/plone-plate-1.0.0-alpha.36/packages/plate/components/ui/heading-node-static.tsx
 * FILE VERSION: @plone/plate 1.0.0-alpha.36
 * DATE: 2026-12-10
 * DEVELOPER: @sneridagh
 * TICKET: https://gitlab.kitconcept.io/kitconcept/distribution-kitconcept-intranet/-/work_items/888
 * CHANGELOG:
 *  - Render the block id as the heading's `id` @sneridagh
 *
 */
import * as React from 'react';

import type { SlateElementProps } from 'platejs/static';

import { SlateElement } from 'platejs/static';

import { BlockInnerContainer } from './block-inner-container';

// Styled by `.slate-h1` … `.slate-h6` in `styles/content.css`.
type HeadingVariant = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

export function HeadingElementStatic({
  variant = 'h1',
  ...props
}: SlateElementProps & { variant?: HeadingVariant | null }) {
  // START CUSTOMIZATION
  // The anchor the table of contents links to. Headings without an id, as in
  // some imported content, get no anchor.
  const id = (props.element.id as string | undefined) || undefined;

  return (
    <SlateElement
      as={variant!}
      {...props}
      attributes={{ ...props.attributes, id }}
    >
      {/* END CUSTOMIZATION */}
      <BlockInnerContainer>{props.children}</BlockInnerContainer>
    </SlateElement>
  );
}

export function H1ElementStatic(props: SlateElementProps) {
  return <HeadingElementStatic variant="h1" {...props} />;
}

export function H2ElementStatic(
  props: React.ComponentProps<typeof HeadingElementStatic>,
) {
  return <HeadingElementStatic variant="h2" {...props} />;
}

export function H3ElementStatic(
  props: React.ComponentProps<typeof HeadingElementStatic>,
) {
  return <HeadingElementStatic variant="h3" {...props} />;
}

export function H4ElementStatic(
  props: React.ComponentProps<typeof HeadingElementStatic>,
) {
  return <HeadingElementStatic variant="h4" {...props} />;
}

export function H5ElementStatic(
  props: React.ComponentProps<typeof HeadingElementStatic>,
) {
  return <HeadingElementStatic variant="h5" {...props} />;
}

export function H6ElementStatic(
  props: React.ComponentProps<typeof HeadingElementStatic>,
) {
  return <HeadingElementStatic variant="h6" {...props} />;
}
