import type { HostInsets } from '@plone/plate/components/editor';

const rightEdgeOf = (selector: string) =>
  document.querySelector(selector)?.getBoundingClientRect().right ?? 0;

/** How far Volto's panels reach over the page from its left and right edge. */
const measureInsets = (): HostInsets => {
  const sidebar = document
    .querySelector('#sidebar .sidebar-container')
    ?.getBoundingClientRect();

  return {
    left: Math.max(
      0,
      rightEdgeOf('#toolbar .toolbar'),
      rightEdgeOf('.navigation-tree-panel'),
    ),
    right: Math.max(0, window.innerWidth - (sidebar?.left ?? Infinity)),
  };
};

/**
 * Reports Volto's toolbar, the navigation tree and the sidebar to the editor,
 * so its popovers keep clear of them (`PlateEditor`'s `observeInsets`).
 *
 * Volto opens and closes the toolbar and the sidebar with a class on the body
 * or the panel, partly with a transition: measure when one changes and when a
 * transition ends.
 */
export function observeVoltoInsets(onChange: (insets: HostInsets) => void) {
  const report = () => onChange(measureInsets());

  report();
  window.addEventListener('resize', report);
  document.addEventListener('transitionend', report, true);

  const observer = new MutationObserver(report);
  observer.observe(document.body, {
    attributes: true,
    attributeFilter: ['class'],
  });
  for (const selector of [
    '.navigation-tree-panel',
    '#sidebar .sidebar-container',
  ]) {
    const panel = document.querySelector(selector);
    if (panel) {
      observer.observe(panel, {
        attributes: true,
        attributeFilter: ['class', 'style'],
      });
    }
  }

  return () => {
    window.removeEventListener('resize', report);
    document.removeEventListener('transitionend', report, true);
    observer.disconnect();
  };
}
