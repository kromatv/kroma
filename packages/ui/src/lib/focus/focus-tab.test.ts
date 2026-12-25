import { type Direction, Directions } from '@kromatv/spatial-nav';
import { describe, expect, it } from 'vitest';
import type { FocusBox } from './focus-here';
import { walkTab } from './focus-tab';

const COLS = 3;
const ROWS = 2;
const TILE = { w: 100, h: 50 };

function grid(start: { row: number; col: number }) {
  const at = { ...start };
  let seq = 0;
  const move = (row: number, col: number) => {
    if (row < 0 || row >= ROWS || col < 0 || col >= COLS) {
      return;
    }
    at.row = row;
    at.col = col;
    seq += 1;
  };
  return {
    at,
    sent: [] as Direction[],
    probe: {
      seq: () => seq,
      box: () => ({ top: at.row * TILE.h, left: at.col * TILE.w, height: TILE.h }),
    },
    send(direction: Direction) {
      this.sent.push(direction);
      if (direction === Directions.RIGHT) {
        move(at.row, at.col + 1);
      }
      if (direction === Directions.LEFT) {
        move(at.row, at.col - 1);
      }
      if (direction === Directions.DOWN) {
        move(at.row + 1, at.col);
      }
      if (direction === Directions.UP) {
        move(at.row - 1, at.col);
      }
    },
  };
}

function refusesAlong() {
  let seq = 0;
  const sent: Direction[] = [];
  const send = (d: Direction) => {
    sent.push(d);
    if (d !== Directions.RIGHT) {
      seq += 1;
    }
  };
  return { sent, send, seq: () => seq };
}

const BOX: FocusBox = { top: 50, left: 0, height: 50 };

function under(boxes: readonly FocusBox[]) {
  const line = [...boxes];
  const sent: Direction[] = [];
  let box: FocusBox | undefined = { ...BOX, top: 0 };
  let seq = 0;
  const send = (direction: Direction) => {
    sent.push(direction);
    if (sent.length > 1 && line.length > 0) {
      box = line.shift();
      seq += 1;
    }
  };
  return { sent, send, probe: { seq: () => seq, box: () => box ?? null } };
}

const DROPPED = [Directions.RIGHT, Directions.DOWN];

describe('the walk back to the start of a line', () => {
  it('ends where the line refuses it', () => {
    const line = under([{ ...BOX, left: 100 }, BOX]);

    walkTab(line.send, line.probe);

    expect(line.sent).toEqual([...DROPPED, Directions.LEFT, Directions.LEFT]);
  });

  it.each([
    [24, 'on the line', [Directions.LEFT, Directions.LEFT]],
    [25, 'off it, and is taken back', [Directions.LEFT, Directions.RIGHT]],
  ])('counts a control %i px lower as %s', (lower, _where, walked) => {
    const line = under([
      { ...BOX, left: 100 },
      { ...BOX, top: BOX.top + lower },
    ]);

    walkTab(line.send, line.probe);

    expect(line.sent).toEqual([...DROPPED, ...walked]);
  });

  it.each([
    [false, [...DROPPED, Directions.LEFT]],
    [true, [Directions.LEFT, Directions.UP, Directions.RIGHT]],
  ])('ends at a control no closer to its edge than the last one, backwards: %s', (back, walked) => {
    const line = under([BOX, BOX, BOX]);

    walkTab(line.send, line.probe, back);

    expect(line.sent).toEqual(walked);
  });

  it('gives up on a line that has no start after 64 controls', () => {
    const line = under(Array.from({ length: 100 }, (_, step) => ({ ...BOX, left: -step })));

    walkTab(line.send, line.probe);

    expect(line.sent).toHaveLength(DROPPED.length + 64);
  });
});

describe('walkTab', () => {
  it('steps along the line while the line lasts', () => {
    const g = grid({ row: 0, col: 0 });
    walkTab((d) => g.send(d), g.probe);
    expect(g.at).toEqual({ row: 0, col: 1 });
    expect(g.sent).toEqual([Directions.RIGHT]);
  });

  it('turns the corner: the end of a row continues at the START of the next', () => {
    const g = grid({ row: 0, col: COLS - 1 });
    walkTab((d) => g.send(d), g.probe);
    expect(g.at).toEqual({ row: 1, col: 0 });
  });

  it('walks backwards to the END of the row above', () => {
    const g = grid({ row: 1, col: 0 });
    walkTab((d) => g.send(d), g.probe, true);
    expect(g.at).toEqual({ row: 0, col: COLS - 1 });
  });

  it('stays put at the last control, having nowhere to turn to', () => {
    const g = grid({ row: ROWS - 1, col: COLS - 1 });
    walkTab((d) => g.send(d), g.probe);
    expect(g.at).toEqual({ row: ROWS - 1, col: COLS - 1 });
  });

  it('stops at the start of the line rather than rewinding off it', () => {
    type Id = 'last' | 'end' | 'start' | 'menu';
    const NODES: Record<Id, { box: FocusBox; to: Partial<Record<Direction, Id>> }> = {
      last: { box: { top: 0, left: 100, height: 50 }, to: { [Directions.DOWN]: 'end' } },
      end: { box: { top: 50, left: 100, height: 50 }, to: { [Directions.LEFT]: 'start' } },
      start: {
        box: { top: 50, left: 0, height: 50 },
        to: { [Directions.LEFT]: 'menu', [Directions.RIGHT]: 'end' },
      },
      menu: { box: { top: -200, left: -150, height: 400 }, to: { [Directions.RIGHT]: 'start' } },
    };
    let at: Id = 'last';
    let seq = 0;
    const probe = { seq: () => seq, box: () => NODES[at].box };
    walkTab((direction) => {
      const next = NODES[at].to[direction];
      if (!next) {
        return;
      }
      at = next;
      seq += 1;
    }, probe);
    expect(at).toBe('start');
  });

  it('stops when the row it dropped into loops instead of ending', () => {
    type Id = 'above' | 'first' | 'last';
    const NODES: Record<Id, { box: FocusBox; to: Partial<Record<Direction, Id>> }> = {
      above: { box: { top: 0, left: 200, height: 50 }, to: { [Directions.DOWN]: 'last' } },
      last: { box: { top: 50, left: 200, height: 50 }, to: { [Directions.LEFT]: 'first' } },
      first: { box: { top: 50, left: 0, height: 50 }, to: { [Directions.LEFT]: 'last' } },
    };
    let at: Id = 'above';
    let seq = 0;
    let sends = 0;
    const probe = { seq: () => seq, box: () => NODES[at].box };
    walkTab((direction) => {
      sends += 1;
      const next = NODES[at].to[direction];
      if (!next) {
        return;
      }
      at = next;
      seq += 1;
    }, probe);
    expect(at).toBe('last');
    expect(sends).toBeLessThan(6);
  });

  const WALKED = [Directions.RIGHT, Directions.DOWN, Directions.LEFT];

  it('stops when the box BEFORE the rewind cannot be measured', () => {
    const g = refusesAlong();
    walkTab(g.send, { seq: g.seq, box: () => null });
    expect(g.sent).toEqual(WALKED);
  });

  it('stops when the box AFTER the rewind cannot be measured', () => {
    const g = refusesAlong();
    let reads = 0;
    const box = (): FocusBox | null => (reads++ === 0 ? { top: 50, left: 100, height: 50 } : null);
    walkTab(g.send, { seq: g.seq, box });
    expect(g.sent).toEqual(WALKED);
  });
});
