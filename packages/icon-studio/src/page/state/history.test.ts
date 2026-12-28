import { expect, it } from 'vitest';
import { designOf } from '../../design/icon-design.fixture';
import { type History, historyOf, type Step, stepped } from './history';

const after = (...steps: Step[]): History => steps.reduce(stepped, historyOf(designOf({ x: 0 })));

const change = (x: number, gesture?: string): Step => ({ kind: 'change', next: { x }, gesture });

const xs = ({ past, design, future }: History) => ({
  past: past.map(({ x }) => x),
  now: design.x,
  future: future.map(({ x }) => x),
});

it('goes back and forth through the changes', () => {
  expect(xs(after(change(1), change(2), { kind: 'undo' }))).toEqual({
    past: [0],
    now: 1,
    future: [2],
  });
  expect(xs(after(change(1), change(2), { kind: 'undo' }, { kind: 'redo' }))).toEqual({
    past: [0, 1],
    now: 2,
    future: [],
  });
});

it('has nothing to undo or redo at either end', () => {
  expect(xs(after({ kind: 'undo' }, { kind: 'redo' }))).toEqual({ past: [], now: 0, future: [] });
});

it('forgets what was undone once something else changes', () => {
  expect(xs(after(change(1), { kind: 'undo' }, change(5)))).toEqual({
    past: [0],
    now: 5,
    future: [],
  });
});

it('counts one gesture as one change, until it settles', () => {
  const dragged = after(change(1, 'move'), change(2, 'move'), change(3, 'move'));
  const again = [{ kind: 'settle' } as const, change(4, 'move')].reduce(stepped, dragged);

  expect(xs(dragged).past).toEqual([0]);
  expect(xs(again).past).toEqual([0, 3]);
});

it('counts another gesture, and a change without one, apart', () => {
  expect(xs(after(change(1, 'move'), change(2, 'turn'), change(3), change(4))).past).toEqual([
    0, 1, 2, 3,
  ]);
});

it('works a change out from the design as it is by then', () => {
  const further: Step = { kind: 'change', next: ({ x }) => ({ x: x + 10 }) };

  expect(xs(after(change(1), further, further)).now).toBe(21);
});

it('keeps the last two hundred changes', () => {
  const steps = Array.from({ length: 250 }, (_, at) => change(at + 1));

  expect(xs(after(...steps)).past).toHaveLength(200);
  expect(xs(after(...steps)).past[0]).toBe(50);
});
