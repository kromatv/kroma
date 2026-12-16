import { entryId } from '@kromatv/core';
import { CardSection } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { bandRows, placeBands } from '#web/features/catalog/browse/browse-bands';
import type { HomeSection } from '#web/features/catalog/home/entries';

const COLUMNS = 6;

const movie = (id: string) => ({
  type: 'movie',
  item: {
    id,
    title: id,
    kind: 'movie',
    year: 2010,
    durationMs: 6_000_000,
    video: null,
    library: 'l1',
    addedAt: '2026-01-01T00:00:00Z',
    metadata: null,
  },
});

function section(id: string, layout: HomeSection['layout'], ids: string[]): HomeSection {
  return CardSection.parse({ id, title: id, layout, items: ids.map(movie) });
}

const order = (n: number) => Array.from({ length: n }, (_, i) => `t${i}`);

const ids = (band: { section: HomeSection }) => band.section.items.map(entryId);

describe('bandRows', () => {
  it('lays the first section after two rows, then one every eight rows', () => {
    expect(bandRows(40, 'added')).toEqual([2, 10, 18, 26, 34]);
  });

  it('keeps four rows under every section and lays eight at most', () => {
    expect(bandRows(13, 'release')).toEqual([2]);
    expect(bandRows(14, 'release')).toEqual([2, 10]);
    expect(bandRows(500, 'rating')).toHaveLength(8);
  });

  it('lays one section in title order, so a letter lands where the rail says', () => {
    expect(bandRows(200, 'title')).toEqual([2]);
  });

  it('lays a short grid its one section under it, and an empty one none', () => {
    expect(bandRows(5, 'added')).toEqual([5]);
    expect(bandRows(0, 'added')).toEqual([]);
  });
});

describe('placeBands', () => {
  it('keeps each section to the titles the grid holds, away from the rows around it', () => {
    const strip = section('decade:1990', 'wide', ['t0', 't20', 'gone', 't40', 't41', 't42', 't43']);

    const [band] = placeBands({
      sections: [strip],
      order: order(200),
      columns: COLUMNS,
      sort: 'added',
    });

    expect(band?.row).toBe(2);
    expect(band && ids(band)).toEqual(['t40', 't41', 't42', 't43']);
  });

  it('draws a title section with the first title it may show', () => {
    const title = section('spotlight:0', 'spotlight', ['t3', 't90', 't91']);

    const [band] = placeBands({
      sections: [title],
      order: order(200),
      columns: COLUMNS,
      sort: 'added',
    });

    expect(band && ids(band)).toEqual(['t90']);
  });

  it('never shows a title in two sections nor two sections of one shape in a row', () => {
    const sections = [
      section('spotlight:0', 'spotlight', ['t100']),
      section('spotlight:1', 'spotlight', ['t101']),
      section('people:x', 'wide', ['t100', 't102', 't103', 't104', 't105']),
    ];

    const placed = placeBands({ sections, order: order(400), columns: COLUMNS, sort: 'added' });

    expect(placed.map((band) => band.section.id)).toEqual([
      'spotlight:0',
      'people:x',
      'spotlight:1',
    ]);
    expect(placed[1] && ids(placed[1])).toEqual(['t102', 't103', 't104', 't105']);
  });

  it('leaves a row alone when no section has enough titles left for it', () => {
    const thin = section('people:y', 'wide', ['t100', 't101', 'gone']);

    expect(
      placeBands({ sections: [thin], order: order(400), columns: COLUMNS, sort: 'added' }),
    ).toEqual([]);
  });

  it('lays a short grid its section under it, nearby titles and all', () => {
    const collection = section('themed:x', 'collection', ['t0', 't1', 't2']);

    const placed = placeBands({
      sections: [collection],
      order: order(12),
      columns: COLUMNS,
      sort: 'added',
    });

    expect(placed.map((band) => [band.row, ids(band).length])).toEqual([[2, 3]]);
  });

  it('places nothing before the grid knows its columns', () => {
    const title = section('spotlight:0', 'spotlight', ['t0']);

    expect(placeBands({ sections: [title], order: order(12), columns: 0, sort: 'added' })).toEqual(
      [],
    );
  });
});
