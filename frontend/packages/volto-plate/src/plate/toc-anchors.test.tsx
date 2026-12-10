import { renderToStaticMarkup } from 'react-dom/server';
import { BaseH2Plugin, BaseH3Plugin } from '@platejs/basic-nodes';
import { BaseTocPlugin } from '@platejs/toc';
import { createStaticEditor, PlateStatic } from 'platejs/static';
import { describe, expect, it, vi } from 'vitest';

import {
  H2ElementStatic,
  H3ElementStatic,
} from '../customizations/@plone/plate/components/ui/heading-node-static';
import { TocElementStatic } from '../customizations/@plone/plate/components/ui/toc-node-static';

const value = [
  { id: 'toc', type: 'toc', children: [{ text: '' }] },
  { id: 'Xk3_9aLq2m', type: 'h2', children: [{ text: 'Main' }] },
  { id: 'b7Fh2kPq0z', type: 'h3', children: [{ text: 'Übersicht' }] },
  { id: 'Qw8rT1yU5i', type: 'h2', children: [{ text: 'Main' }] },
];

const render = (nodes: object[] = value) => {
  const editor = createStaticEditor({
    plugins: [
      BaseH2Plugin.withComponent(H2ElementStatic),
      BaseH3Plugin.withComponent(H3ElementStatic),
      BaseTocPlugin.withComponent(TocElementStatic),
    ],
    value: nodes as any,
  });
  return parseMarkup(renderToStaticMarkup(<PlateStatic editor={editor} />));
};

// Parses the markup without a DOM: the attributes this test needs, in order.
const parseMarkup = (html: string) => ({
  headingIds: [...html.matchAll(/<h[23][^>]*?\sid="([^"]*)"/g)].map(
    (m) => m[1],
  ),
  headingsWithoutId: [...html.matchAll(/<h[23](?![^>]*\sid=)[^>]*>/g)].length,
  tocHrefs: [...html.matchAll(/<a(?=[^>]*class="block-toc__item")[^>]*>/g)].map(
    (m) => /\shref="([^"]*)"/.exec(m[0])?.[1] ?? null,
  ),
  tocButtons: [
    ...html.matchAll(/<button(?=[^>]*class="block-toc__item")[^>]*>/g),
  ].length,
  html,
});

describe('table of contents anchors', () => {
  it('renders the block id as the id of each heading', () => {
    expect(render().headingIds).toEqual([
      'Xk3_9aLq2m',
      'b7Fh2kPq0z',
      'Qw8rT1yU5i',
    ]);
  });

  it('links each entry to the anchor of its heading', () => {
    expect(render().tocHrefs).toEqual([
      '#Xk3_9aLq2m',
      '#b7Fh2kPq0z',
      '#Qw8rT1yU5i',
    ]);
  });

  it('cannot render a layout id such as "main" for a heading titled so', () => {
    const { html } = render();

    expect(html).not.toContain('id="main"');
    expect(html).not.toContain('href="#main"');
  });

  it('keeps buttons for headings without an id, without key warnings', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = render(value.map(({ id: _id, ...node }) => node));

    expect(result.headingIds).toEqual([]);
    expect(result.headingsWithoutId).toBe(3);
    expect(result.tocHrefs).toEqual([]);
    expect(result.tocButtons).toBe(3);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it('gives headings that share an id distinct keys', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = render([
      value[0],
      { id: 'dup', type: 'h2', children: [{ text: 'One' }] },
      { id: 'dup', type: 'h2', children: [{ text: 'Two' }] },
    ]);

    expect(result.tocHrefs).toEqual(['#dup', '#dup']);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
