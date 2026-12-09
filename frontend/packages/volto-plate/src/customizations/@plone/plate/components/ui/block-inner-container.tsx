/**
 * OVERRIDE block-inner-container.tsx
 * REASON: Tables and code blocks render the comment/suggestion discussion
 *   around their inner container instead of inside `<tbody>` / `<code>`.
 * FILE: https://github.com/plone/aurora/blob/plone-plate-1.0.0-alpha.36/packages/plate/components/ui/block-inner-container.tsx
 * FILE VERSION: @plone/plate 1.0.0-alpha.36
 * DATE: 2026-10-16
 * DEVELOPER: @Tishasoumya-02
 * CHANGELOG:
 *  - Wrap the inner container in the block's discussion slot @Tishasoumya-02
 *  - Sync with @plone/plate 1.0.0-alpha.36: pass every div prop through @sneridagh
 *
 */
import type { ComponentProps } from 'react';

import { cn } from '@plone/plate/lib/utils';

// START CUSTOMIZATION
import { DiscussionSlot } from '../../../../../plate/discussion-slot';
// END CUSTOMIZATION

type BlockInnerContainerProps = ComponentProps<'div'>;

export function BlockInnerContainer({
  children,
  className,
  ...props
}: BlockInnerContainerProps) {
  return (
    // START CUSTOMIZATION
    <DiscussionSlot>
      {/* END CUSTOMIZATION */}
      <div className={cn('block-inner-container', className)} {...props}>
        {children}
      </div>
      {/* START CUSTOMIZATION */}
    </DiscussionSlot>
    // END CUSTOMIZATION
  );
}
