import { beforeEach, expect, it, vi } from 'vitest';
import { oneAfterTheOther, type Turn } from '#web/features/playback/engine/one-after-the-other';

beforeEach(() => {
  vi.useFakeTimers();
  vi.advanceTimersByTime(60_000);
});

function twoPieces() {
  const nextTurn = oneAfterTheOther();
  const turns: Turn[] = [];
  const ends: ((outcome: Promise<void>) => void)[] = [];
  const piece = () =>
    nextTurn((turn) => {
      turns.push(turn);
      return new Promise<void>((resolve) => ends.push(resolve));
    });
  const first = piece();
  const second = piece();
  return { first, second, turns, ends };
}

it('asks for a piece as soon as what is missing of the one before comes within a journey', async () => {
  const { turns } = twoPieces();
  await vi.advanceTimersByTimeAsync(300);
  turns[0]?.answered(1000);
  await vi.advanceTimersByTimeAsync(600);
  turns[0]?.took(600);
  await vi.advanceTimersByTimeAsync(100);
  const before = turns.length;

  turns[0]?.took(100);
  await vi.advanceTimersByTimeAsync(0);

  expect([before, turns.length]).toEqual([1, 2]);
});

it.each([
  ['is in', () => Promise.resolve()],
  ['fails', () => Promise.reject(new Error('cut'))],
])('asks for a piece whose size nobody told once the one before %s', async (_how, outcome) => {
  const { first, turns, ends } = twoPieces();
  first.catch(() => undefined);
  await vi.advanceTimersByTimeAsync(300);
  turns[0]?.answered(Number.NaN);
  await vi.advanceTimersByTimeAsync(300);
  turns[0]?.took(900);
  await vi.advanceTimersByTimeAsync(0);
  const during = turns.length;

  ends[0]?.(outcome());
  await vi.advanceTimersByTimeAsync(0);

  expect([during, turns.length]).toEqual([1, 2]);
});

it('asks for a piece after five seconds whatever becomes of the one before', async () => {
  const { turns } = twoPieces();

  await vi.advanceTimersByTimeAsync(4999);
  const before = turns.length;
  await vi.advanceTimersByTimeAsync(1);

  expect([before, turns.length]).toEqual([1, 2]);
});
