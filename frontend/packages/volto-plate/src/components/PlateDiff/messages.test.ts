import { describe, expect, it } from 'vitest';
import { createIntl } from 'react-intl';
import { computeDiff, type DiffOperation } from '@platejs/diff';
import type { TElement, Value } from 'platejs';
import { diffOptions } from './diffOptions';
import { changeSummary, describeOperation, withWidthContext } from './messages';

const intl = createIntl({ locale: 'en', messages: {} });

const update = (
  properties: Record<string, unknown>,
  newProperties: Record<string, unknown>,
) => ({ type: 'update', properties, newProperties }) as DiffOperation;

const table = (props: Record<string, unknown>): TElement => ({
  type: 'table',
  id: 't',
  children: [
    {
      type: 'tr',
      children: [
        { type: 'td', children: [{ type: 'p', children: [{ text: 'a' }] }] },
      ],
    },
  ],
  ...props,
});

/** The summary of the table's update in the diff of two versions. */
const summaryOf = (
  before: Record<string, unknown>,
  after: Record<string, unknown>,
) => {
  const [node] = computeDiff(
    [table(before)] as Value,
    [table(after)] as Value,
    {
      ignoreProps: ['id'],
      getUpdateProps: (old, properties, newProperties) =>
        withWidthContext(
          old as unknown as Record<string, unknown>,
          properties,
          newProperties,
        ),
    },
  ) as (TElement & { diffOperation?: DiffOperation })[];
  return node.diffOperation ? changeSummary(node.diffOperation, intl) : null;
};

describe('changeSummary', () => {
  it('describes property changes', () => {
    expect(
      changeSummary(
        update(
          { align: 'left', blockWidth: 'default' },
          { align: 'center', blockWidth: 'layout' },
        ),
        intl,
      ),
    ).toBe('Alignment: Left → Centred, Width: Standard → Wide');
  });

  it('is empty for an insert or a delete', () => {
    expect(changeSummary({ type: 'insert' } as DiffOperation, intl)).toBe('');
  });

  it('shows a step and a custom width as one width line', () => {
    expect(
      changeSummary(
        update(
          { blockWidth: 'medium' },
          { blockWidth: 'medium', tableWidth: 1180 },
        ),
        intl,
      ),
    ).toBe('Width: Medium → 1180px');
    expect(
      changeSummary(
        update(
          { blockWidth: 'medium', tableWidth: 1180 },
          { blockWidth: 'layout', tableWidth: undefined },
        ),
        intl,
      ),
    ).toBe('Width: 1180px → Wide');
    expect(
      changeSummary(update({ tableWidth: 1180 }, { tableWidth: 1500 }), intl),
    ).toBe('Width: 1180px → 1500px');
  });

  it('keeps the other properties next to the width line', () => {
    expect(
      changeSummary(
        update(
          { blockWidth: 'full', align: 'left' },
          { blockWidth: 'full', tableWidth: 1180, align: 'center' },
        ),
        intl,
      ),
    ).toBe('Width: Full width → 1180px, Alignment: Left → Centred');
  });

  it('writes the px value without digit grouping', () => {
    const de = createIntl({ locale: 'de', messages: {} });
    expect(
      changeSummary(
        update(
          { blockWidth: 'default' },
          { blockWidth: 'default', tableWidth: 1180 },
        ),
        de,
      ),
    ).toBe('Width: Standard → 1180px');
  });
});

describe('changeSummary of computeDiff with withWidthContext', () => {
  it('reads a drag from a step as "Medium → 1180px"', () => {
    expect(
      summaryOf(
        { blockWidth: 'medium' },
        { blockWidth: 'medium', tableWidth: 1180 },
      ),
    ).toBe('Width: Medium → 1180px');
  });

  it('reads a reset to a step as "1180px → Wide"', () => {
    expect(
      summaryOf(
        { blockWidth: 'medium', tableWidth: 1180 },
        { blockWidth: 'layout' },
      ),
    ).toBe('Width: 1180px → Wide');
    expect(
      summaryOf(
        { blockWidth: 'medium', tableWidth: 1180 },
        { blockWidth: 'medium' },
      ),
    ).toBe('Width: 1180px → Medium');
  });

  it('reads a changed custom width', () => {
    expect(
      summaryOf(
        { blockWidth: 'default', tableWidth: 900 },
        { blockWidth: 'default', tableWidth: 1180 },
      ),
    ).toBe('Width: 900px → 1180px');
  });

  it('leaves a step change without custom width as it was', () => {
    expect(summaryOf({ blockWidth: 'default' }, { blockWidth: 'full' })).toBe(
      'Width: Standard → Full width',
    );
  });
});

describe('changeSummary of column widths', () => {
  it('names the column widths in px', () => {
    expect(
      changeSummary(
        update({ colSizes: [180, 240, 360] }, { colSizes: [200, 240, 340] }),
        intl,
      ),
    ).toBe('Column widths: 180, 240, 360 px → 200, 240, 340 px');
    expect(changeSummary(update({}, { colSizes: [1200, 240] }), intl)).toBe(
      'Column widths: not set → 1200, 240 px',
    );
  });

  it('leaves them out next to a width change', () => {
    expect(
      changeSummary(
        update(
          { colSizes: [180, 240, 360], blockWidth: 'medium' },
          {
            colSizes: [272, 363, 545],
            blockWidth: 'medium',
            tableWidth: 1180,
          },
        ),
        intl,
      ),
    ).toBe('Width: Medium → 1180px');
    expect(
      changeSummary(
        update(
          { colSizes: [400, 400], blockWidth: 'full' },
          { colSizes: [390, 390], blockWidth: 'medium' },
        ),
        intl,
      ),
    ).toBe('Width: Full width → Medium');
  });
});

describe('changeSummary of a step change under a custom width', () => {
  it('names the step when both sides show the same custom width', () => {
    expect(
      changeSummary(
        update(
          { blockWidth: 'medium', tableWidth: 960 },
          { blockWidth: 'full', tableWidth: 960 },
        ),
        intl,
      ),
    ).toBe('Width: Medium → Full width');
    expect(
      summaryOf(
        { blockWidth: 'medium', tableWidth: 960 },
        { blockWidth: 'full', tableWidth: 960 },
      ),
    ).toBe('Width: Medium → Full width');
  });
});

describe('changeSummary of a table alignment', () => {
  it('reads "Alignment: Left → Centred" and back', () => {
    expect(summaryOf({}, { tableAlign: 'center' })).toBe(
      'Alignment: Left → Centred',
    );
    expect(summaryOf({ tableAlign: 'center' }, {})).toBe(
      'Alignment: Centred → Left',
    );
  });

  it('keeps the width line next to it', () => {
    expect(
      summaryOf(
        { blockWidth: 'medium' },
        { blockWidth: 'medium', tableWidth: 1180, tableAlign: 'center' },
      ),
    ).toBe('Width: Medium → 1180px, Alignment: Left → Centred');
  });
});

describe('changeSummary of a suggestion', () => {
  const diffOf = (one: object[], two: object[]) =>
    computeDiff(one as Value, two as Value, diffOptions);
  /** The description of the one changed node, as its tooltip or label. */
  const described = (nodes: object[]): string[] => {
    const found: string[] = [];
    const walk = (node: any) => {
      if (node.diffOperation) {
        found.push(describeOperation(node.diffOperation, intl));
      }
      (node.children ?? []).forEach(walk);
    };
    nodes.forEach(walk);
    return found;
  };
  const paragraph = (...children: object[]) => ({
    type: 'p',
    id: 'p',
    children,
  });
  const data = (id: string, type: string) => ({
    id,
    type,
    userId: 'miriam',
    createdAt: 1767261600000,
  });
  const insertion = {
    text: 'more ',
    suggestion: true,
    suggestion_s1: data('s1', 'insert'),
  };
  const removal = {
    text: 'words',
    suggestion: true,
    suggestion_s2: data('s2', 'remove'),
  };
  const plain = [paragraph({ text: 'Some words here' })];
  const pending = [
    paragraph({ text: 'Some ' }, insertion, { text: 'words here' }),
  ];
  const accepted = [paragraph({ text: 'Some more words here' })];
  const toRemove = [paragraph({ text: 'Some ' }, removal, { text: ' here' })];

  it.each([
    [
      'accepting a suggested insertion',
      pending,
      accepted,
      'Changed · Suggested insertion accepted',
    ],
    [
      'adding a removal suggestion',
      plain,
      toRemove,
      'Changed · Suggested removal',
    ],
    [
      'rejecting a removal suggestion',
      toRemove,
      plain,
      'Changed · Suggested removal rejected',
    ],
    // The suggested text is new text.
    ['a pending suggested insertion', plain, pending, 'Added'],
  ])('text: %s', (_name, one, two, expected) => {
    expect(described(diffOf(one, two))).toEqual([expected]);
  });

  const block = (suggestion?: object) => [
    {
      ...paragraph({ text: 'A paragraph' }),
      ...(suggestion && { suggestion }),
    },
  ];
  const onBlock = (type: string) => ({
    ...data('s3', type),
    isLineBreak: false,
  });

  it.each([
    [
      'accepting a suggested insertion',
      block(onBlock('insert')),
      block(),
      'Changed · Suggested insertion accepted',
    ],
    [
      'adding a removal suggestion',
      block(),
      block(onBlock('remove')),
      'Changed · Suggested removal',
    ],
    [
      'rejecting a removal suggestion',
      block(onBlock('remove')),
      block(),
      'Changed · Suggested removal rejected',
    ],
    [
      'a suggested insertion on a block that was there',
      block(),
      block(onBlock('insert')),
      'Changed · Suggested insertion',
    ],
  ])('block: %s', (_name, one, two, expected) => {
    expect(described(diffOf(one, two))).toEqual([expected]);
  });

  describe('of a formatting', () => {
    const formatting = (extra = {}) => ({
      ...data('s4', 'update'),
      newProperties: { bold: true },
      ...extra,
    });
    const suggested = [
      paragraph(
        { text: 'Some ' },
        {
          text: 'words',
          bold: true,
          suggestion: true,
          suggestion_s4: formatting(),
        },
        { text: ' here' },
      ),
    ];
    const bold = [
      paragraph(
        { text: 'Some ' },
        { text: 'words', bold: true },
        { text: ' here' },
      ),
    ];

    it.each([
      [
        'suggested',
        plain,
        suggested,
        'Changed · Suggested formatting, bold: not set → yes',
      ],
      // The diff names bold as removed in both cases, so they read alike.
      [
        'accepted',
        suggested,
        bold,
        'Changed · Suggested formatting accepted or rejected, bold: yes → not set',
      ],
      [
        'rejected',
        suggested,
        plain,
        'Changed · Suggested formatting accepted or rejected, bold: yes → not set',
      ],
    ])('text: %s', (_name, one, two, expected) => {
      expect(described(diffOf(one, two))).toEqual([expected]);
    });

    const aligned = (suggestion?: object, align?: string) => [
      {
        ...paragraph({ text: 'A paragraph' }),
        ...(align && { align }),
        ...(suggestion && { suggestion }),
      },
    ];
    const onBlockUpdate = {
      ...onBlock('update'),
      newProperties: { align: 'center' },
    };

    it.each([
      [
        'suggested',
        aligned(),
        aligned(onBlockUpdate, 'center'),
        'Changed · Suggested formatting, Alignment: not set → Centred',
      ],
      [
        'accepted',
        aligned(onBlockUpdate, 'center'),
        aligned(undefined, 'center'),
        'Changed · Suggested formatting accepted or rejected',
      ],
      [
        'rejected',
        aligned(onBlockUpdate, 'center'),
        aligned(),
        'Changed · Suggested formatting accepted or rejected, Alignment: Centred → not set',
      ],
    ])('block: %s', (_name, one, two, expected) => {
      expect(described(diffOf(one, two))).toEqual([expected]);
    });
  });

  it('never shows a key, an id, a user or a time', () => {
    const all = [
      ...described(diffOf(pending, accepted)),
      ...described(diffOf(plain, toRemove)),
      ...described(diffOf(block(), block(onBlock('remove')))),
      // One suggestion in place of another.
      ...described(
        diffOf(toRemove, [
          paragraph(
            { text: 'Some ' },
            {
              ...removal,
              suggestion_s2: undefined,
              suggestion_s9: data('s9', 'remove'),
            },
            { text: ' here' },
          ),
        ]),
      ),
    ].join(' | ');
    expect(all).not.toMatch(/suggestion_|s1|s2|s3|s9|miriam|1767|\{|not set/);
    expect(all).toContain('Suggestion changed');
  });

  it('names a change of the formatting next to it', () => {
    const bold = [
      paragraph(
        { text: 'Some ' },
        { ...removal, bold: true },
        { text: ' here' },
      ),
    ];
    expect(described(diffOf(plain, bold))).toEqual([
      'Changed · Suggested removal, bold: not set → yes',
    ]);
  });
});
