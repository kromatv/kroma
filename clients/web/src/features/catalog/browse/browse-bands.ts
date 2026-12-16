import type { SortMode } from '@kromatv/core';
import { entryId, type HomeSection } from '#web/features/catalog/home/entries';

const HEAD_ROWS = 2;
const EVERY_ROWS = 8;
const ROWS_UNDER = 4;
const MOST = 8;
const NEAR_ROWS = 3;
const FEWEST_IN_A_ROW = 4;
const FEWEST_IN_A_COLLECTION = 3;

/** A section of a browse page with the rows of the grid above it. */
export interface PlacedBand {
  row: number;
  section: HomeSection;
}

export interface BandPlan {
  sections: readonly HomeSection[];
  /** The ids of the grid's titles, in its order. */
  order: readonly string[];
  columns: number;
  sort: SortMode;
}

/** The rows of a `rows`-row grid a section may follow: the second, then every
 * eighth while four rows are left under it, eight at most, or the last alone
 * when the grid is too short for that. A grid in title order has only the
 * first, so a letter jump lands where the rail promises. */
export function bandRows(rows: number, sort: SortMode): number[] {
  if (rows <= 0) {
    return [];
  }
  if (rows < HEAD_ROWS + ROWS_UNDER) {
    return [rows];
  }
  const out = [HEAD_ROWS];
  const last = sort === 'title' ? HEAD_ROWS : rows - ROWS_UNDER;
  for (let row = HEAD_ROWS + EVERY_ROWS; row <= last && out.length < MOST; row += EVERY_ROWS) {
    out.push(row);
  }
  return out;
}

type Shape = 'title' | 'collection' | 'row';

const shapeOf = ({ layout }: HomeSection): Shape => {
  if (layout === 'spotlight') {
    return 'title';
  }
  return layout === 'collection' ? 'collection' : 'row';
};

const FEWEST: Record<Shape, number> = {
  title: 1,
  collection: FEWEST_IN_A_COLLECTION,
  row: FEWEST_IN_A_ROW,
};

interface Pass {
  rowOf: ReadonlyMap<string, number>;
  near: number;
  used: Set<string>;
  left: HomeSection[];
  last?: Shape;
}

function narrowed(section: HomeSection, row: number, pass: Pass): HomeSection | null {
  const far = (at: number | undefined) =>
    at !== undefined && (at < row - pass.near || at >= row + pass.near);
  const kept = section.items.filter((entry) => {
    const id = entryId(entry);
    return !pass.used.has(id) && far(pass.rowOf.get(id));
  });
  const shape = shapeOf(section);
  const items = shape === 'title' ? kept.slice(0, 1) : kept;
  return items.length >= FEWEST[shape] ? { ...section, items } : null;
}

function take(row: number, pass: Pass): PlacedBand | null {
  for (const [index, section] of pass.left.entries()) {
    const kept = shapeOf(section) === pass.last ? null : narrowed(section, row, pass);
    if (kept) {
      pass.left.splice(index, 1);
      return { row, section: kept };
    }
  }
  return null;
}

/** Where the sections of a browse page go across its grid, and what each keeps
 * there: only titles the grid holds, none another section shows, none in the
 * rows around it unless the grid is too short to spare them, and never two
 * sections of one shape one after the other. A row of the grid with no section
 * good enough for it is left alone. */
export function placeBands({ sections, order, columns, sort }: BandPlan): PlacedBand[] {
  if (columns <= 0) {
    return [];
  }
  const rows = Math.ceil(order.length / columns);
  const rowOf = new Map(order.map((id, index) => [id, Math.floor(index / columns)]));
  const near = rows < HEAD_ROWS + ROWS_UNDER ? 0 : NEAR_ROWS;
  const pass: Pass = { rowOf, near, used: new Set(), left: [...sections] };
  const placed: PlacedBand[] = [];
  for (const row of bandRows(rows, sort)) {
    const band = take(row, pass);
    pass.last = band ? shapeOf(band.section) : undefined;
    if (band) {
      placed.push(band);
      band.section.items.forEach((entry) => pass.used.add(entryId(entry)));
    }
  }
  return placed;
}
