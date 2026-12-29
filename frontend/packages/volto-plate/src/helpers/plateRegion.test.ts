import { describe, expect, it } from 'vitest';

import { MAIN_REGION, PLATE_TYPE, SOMERSAULT_KEY } from '../constants';
import {
  getPlateRegion,
  hasPlateRegion,
  isSameRegion,
  migrateSomersaultRegion,
} from './plateRegion';

const value = [{ type: 'p', children: [{ text: 'Hello' }] }];
const discussions = { d1: { id: 'd1' } };

describe('getPlateRegion', () => {
  it('returns the main region', () => {
    const main = { '@type': PLATE_TYPE, value };
    expect(getPlateRegion({ [MAIN_REGION]: main })).toBe(main);
  });

  it('returns the legacy block of content not migrated yet', () => {
    const legacy = { '@type': SOMERSAULT_KEY, value };
    expect(getPlateRegion({ [SOMERSAULT_KEY]: legacy })).toBe(legacy);
  });

  it('prefers main when both exist', () => {
    const main = { '@type': PLATE_TYPE, value };
    const legacy = { '@type': SOMERSAULT_KEY, value: [] };
    expect(
      getPlateRegion({ [SOMERSAULT_KEY]: legacy, [MAIN_REGION]: main }),
    ).toBe(main);
  });

  it('returns undefined for content without a Plate region', () => {
    expect(getPlateRegion(undefined)).toBeUndefined();
    expect(getPlateRegion(null)).toBeUndefined();
    expect(getPlateRegion({ abc: { '@type': 'slate' } })).toBeUndefined();
  });
});

describe('hasPlateRegion', () => {
  it('detects both shapes', () => {
    expect(hasPlateRegion({ [MAIN_REGION]: { '@type': PLATE_TYPE } })).toBe(
      true,
    );
    expect(
      hasPlateRegion({ [SOMERSAULT_KEY]: { '@type': SOMERSAULT_KEY } }),
    ).toBe(true);
    expect(hasPlateRegion({ abc: { '@type': 'slate' } })).toBe(false);
    expect(hasPlateRegion(undefined)).toBe(false);
  });
});

describe('migrateSomersaultRegion', () => {
  it('renames the legacy block to main, keeping its other fields', () => {
    const blocks = {
      [SOMERSAULT_KEY]: { '@type': SOMERSAULT_KEY, value, discussions },
      other: { '@type': 'slate' },
    };
    const blocksLayout = { items: [SOMERSAULT_KEY, 'other'] };

    const result = migrateSomersaultRegion(blocks, blocksLayout);

    expect(result.blocks).toEqual({
      [MAIN_REGION]: { '@type': PLATE_TYPE, value, discussions },
      other: { '@type': 'slate' },
    });
    expect(result.blocksLayout).toEqual({ items: ['other'] });
  });

  it('does not mutate its arguments', () => {
    const blocks = { [SOMERSAULT_KEY]: { '@type': SOMERSAULT_KEY, value } };
    const blocksLayout = { items: [SOMERSAULT_KEY] };

    migrateSomersaultRegion(blocks, blocksLayout);

    expect(blocks).toEqual({
      [SOMERSAULT_KEY]: { '@type': SOMERSAULT_KEY, value },
    });
    expect(blocksLayout).toEqual({ items: [SOMERSAULT_KEY] });
  });

  it('keeps main and drops the legacy block when both exist', () => {
    const main = { '@type': PLATE_TYPE, value };
    const blocks = {
      [SOMERSAULT_KEY]: { '@type': SOMERSAULT_KEY, value: [] },
      [MAIN_REGION]: main,
    };

    expect(migrateSomersaultRegion(blocks).blocks).toEqual({
      [MAIN_REGION]: main,
    });
  });

  it('returns the same objects when there is nothing to migrate', () => {
    const blocks = { [MAIN_REGION]: { '@type': PLATE_TYPE, value } };
    const blocksLayout = { items: [] };

    const result = migrateSomersaultRegion(blocks, blocksLayout);

    expect(result.blocks).toBe(blocks);
    expect(result.blocksLayout).toBe(blocksLayout);
  });

  it('drops a legacy layout entry even without the legacy block', () => {
    const blocks = { [MAIN_REGION]: { '@type': PLATE_TYPE, value } };
    const result = migrateSomersaultRegion(blocks, {
      items: [SOMERSAULT_KEY],
    });

    expect(result.blocks).toBe(blocks);
    expect(result.blocksLayout).toEqual({ items: [] });
  });

  it('handles missing blocks and layout', () => {
    expect(migrateSomersaultRegion(undefined, undefined)).toEqual({
      blocks: undefined,
      blocksLayout: undefined,
    });
  });
});

describe('isSameRegion', () => {
  const region = (url = '/wiki/data.csv', text = 'Hello') => ({
    '@type': PLATE_TYPE,
    users: {},
    value: [
      { type: 'p', children: [{ text, bold: true }] },
      {
        type: 'ploneBlock',
        '@type': 'csvtable',
        url,
        children: [{ text: '' }],
      },
    ],
  });
  const samePath = (a: string, b: string) =>
    a.replace('http://backend:8080/Plone', '') ===
    b.replace('http://backend:8080/Plone', '');

  it('is true for the same object and for a copy of it', () => {
    const a = region();
    expect(isSameRegion(a, a)).toBe(true);
    expect(isSameRegion(a, region())).toBe(true);
    expect(isSameRegion(undefined, undefined)).toBe(true);
  });

  it('does not depend on the order of the keys', () => {
    const { users, ...rest } = region();
    expect(isSameRegion(region(), { ...rest, users })).toBe(true);
  });

  it('is false when a text, a mark, a node or a field differs', () => {
    expect(isSameRegion(region(), region('/wiki/data.csv', 'Bye'))).toBe(false);
    expect(isSameRegion(region(), region('/wiki/other.csv'))).toBe(false);
    const fewer = region();
    fewer.value.pop();
    expect(isSameRegion(region(), fewer)).toBe(false);
    expect(isSameRegion(fewer, region())).toBe(false);
    expect(isSameRegion(region(), { ...region(), discussions })).toBe(false);
    expect(isSameRegion({ ...region(), discussions }, region())).toBe(false);
    expect(isSameRegion(region(), undefined)).toBe(false);
    expect(isSameRegion(null, region())).toBe(false);
    expect(isSameRegion({ a: undefined }, { b: undefined })).toBe(false);
    expect(isSameRegion([], {})).toBe(false);
    expect(isSameRegion({ a: 1 }, { a: '1' })).toBe(false);
  });

  it('asks the given function about strings that differ', () => {
    const backend = region('http://backend:8080/Plone/wiki/data.csv');
    expect(isSameRegion(backend, region())).toBe(false);
    expect(isSameRegion(backend, region(), samePath)).toBe(true);
    expect(isSameRegion(backend, region('/wiki/other.csv'), samePath)).toBe(
      false,
    );
  });
});
