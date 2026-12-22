// @vitest-environment jsdom

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { GridColumn } from './table-columns';
import { type ColumnResize, useColumnLayout } from './table-layout';

const COLUMNS: readonly GridColumn[] = [{ heading: 0 }, { heading: 0 }, { heading: 0, from: 'lg' }];
const SAVED = JSON.stringify({ '0,1': [70, 30] });
const NARROW = 0;

function open(over: Partial<Parameters<typeof useColumnLayout>[0]> = {}) {
  const options = { columns: COLUMNS, step: NARROW, resizable: true, autoSaveId: 'history' };
  const view = renderHook(() => useColumnLayout({ ...options, storage: undefined, ...over }));
  const shares = () => COLUMNS.map((_, at) => view.result.current.resize?.share(at));
  const bases = () => view.result.current.boxes?.map((box) => box.flexBasis);
  const move = (run: (resize: ColumnResize | null) => void) =>
    act(() => run(view.result.current.resize));
  return { bases, move, shares };
}

type Table = ReturnType<typeof open>;

function measure({ move }: Table, ...widths: number[]) {
  move((resize) => widths.forEach((width, at) => resize?.measure(at, width)));
}

function dragged({ move }: Table, by: number) {
  move((resize) => resize?.begin());
  move((resize) => resize?.drag(0, by, false));
}

function dropped(table: Table, by: number) {
  dragged(table, by);
  table.move((resize) => resize?.drag(0, by, true));
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('useColumnLayout', () => {
  it('says each column has no share until one of them is measured', () => {
    const table = open();

    measure(table, 0, 0);

    expect(table.shares()).toEqual([0, 0, 0]);
  });

  it('gives a column that is not on screen no share', () => {
    const table = open();

    measure(table, 300, 100, 500);

    expect(table.shares()).toEqual([75, 25, 0]);
  });

  it('does not move a boundary before the columns are measured', () => {
    const table = open();

    dropped(table, 100);

    expect(table.bases()).toBeUndefined();
    expect(localStorage.getItem('history')).toBeNull();
  });

  it('does not move the boundary of a column that is not on screen', () => {
    const table = open();
    measure(table, 300, 300);

    table.move((resize) => resize?.begin());
    table.move((resize) => resize?.drag(2, 60, true));

    expect(table.bases()).toBeUndefined();
  });

  it('stores the widths once the boundary is let go, not while it moves', () => {
    const table = open();
    measure(table, 300, 300);

    dragged(table, 60);
    expect(table.bases()).toEqual(['60%', '40%', '0%']);
    expect(localStorage.getItem('history')).toBeNull();

    dropped(table, 60);
    expect(localStorage.getItem('history')).toBe(JSON.stringify({ '0,1': [70, 30] }));
  });

  it('opens on the widths this browser keeps when it is given no store', () => {
    localStorage.setItem('history', SAVED);

    expect(open().bases()).toEqual(['70%', '30%', '0%']);
  });

  it('keeps nothing when it is told there is no store', () => {
    localStorage.setItem('history', SAVED);

    expect(open({ storage: null }).bases()).toBeUndefined();
  });

  it('leaves the kept widths alone on a table that does not resize', () => {
    localStorage.setItem('history', SAVED);

    expect(open({ resizable: false }).bases()).toBeUndefined();
  });

  it('drops kept widths that count another number of columns', () => {
    localStorage.setItem('history', JSON.stringify({ '0,1': [50, 30, 20] }));

    expect(open().bases()).toBeUndefined();
  });
});
