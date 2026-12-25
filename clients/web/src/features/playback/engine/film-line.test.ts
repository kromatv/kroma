import { beforeEach, expect, it, vi } from 'vitest';
import { FilmLine, type Piece } from '#web/features/playback/engine/film-line';
import { pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';

const FOLDER = 'https://home.test/hls/copy/0/0';
const NAMES = ['one.m4s?t=1', 'two.m4s?t=1', 'three.m4s?t=1', 'four.m4s?t=1'];

const at = (name: string) => `${FOLDER}/${name}.m4s?t=1`;

interface Brought extends Piece {
  nearly: () => Promise<void>;
  isGivenUp: boolean;
}

function filmLine(names: readonly string[] = NAMES) {
  const brought: Brought[] = [];
  const line = new FilmLine((uri) => {
    const { promise, answer } = pendingAnswer<void>();
    const piece: Brought = {
      uri,
      nearlyIn: promise,
      nearly: async () => {
        answer();
        await promise;
        await promise;
      },
      isGivenUp: false,
      giveUp: () => {
        piece.isGivenUp = true;
      },
    };
    brought.push(piece);
    return piece;
  });
  line.listed(names);
  return { line, asked: () => brought.map(({ uri }) => uri), brought };
}

beforeEach(() => {
  vi.useFakeTimers();
});

it('asks for the next piece once the one a player took is nearly in', async () => {
  const { line, asked } = filmLine();
  const one = line.take(at('one'));
  const before = asked();

  await one.nearly();

  expect([before, asked()]).toEqual([[at('one')], [at('one'), at('two')]]);
});

it('hands over the piece it asked for ahead, and goes on only from there', async () => {
  const { line, asked, brought } = filmLine();
  await line.take(at('one')).nearly();
  await brought[1]?.nearly();
  const before = asked();

  const two = line.take(at('two'));
  await two.nearly();

  expect(two).toBe(brought[1]);
  expect([before, asked()]).toEqual([
    [at('one'), at('two')],
    [at('one'), at('two'), at('three')],
  ]);
});

it('gives up what it asked for ahead when the player goes elsewhere', async () => {
  const { line, asked, brought } = filmLine();
  await line.take(at('one')).nearly();

  await line.take(at('three')).nearly();

  expect(brought.map(({ isGivenUp }) => isGivenUp)).toEqual([false, true, false, false]);
  expect(asked()).toEqual([at('one'), at('two'), at('three'), at('four')]);
});

it('asks for what follows as soon as the list says what it is', async () => {
  const { line, asked } = filmLine(NAMES.slice(0, 1));
  await line.take(at('one')).nearly();
  const before = asked();

  line.listed(NAMES);

  expect([before, asked()]).toEqual([[at('one')], [at('one'), at('two')]]);
});

it('goes on from film that came another way', async () => {
  const { line, asked } = filmLine();
  const { promise, answer } = pendingAnswer<void>();
  line.follow({ uri: `${FOLDER}/two.m4s`, nearlyIn: promise });
  const before = asked();

  answer();
  await promise;

  expect([before, asked()]).toEqual([[], [at('three')]]);
});

it('stays where it is when that film never came', async () => {
  const { line, asked } = filmLine();

  line.follow({ uri: at('two'), nearlyIn: Promise.reject(new Error('cut short')) });
  await vi.advanceTimersByTimeAsync(0);

  expect(asked()).toEqual([]);
});

it('leaves the line alone for what the list does not name', async () => {
  const { line, asked, brought } = filmLine();
  await line.take(at('one')).nearly();

  await line.take(at('init')).nearly();

  expect(asked()).toEqual([at('one'), at('two'), at('init')]);
  expect(brought[1]?.isGivenUp).toBe(false);
});

it('gives up a piece nobody took for a minute', async () => {
  const { line, brought } = filmLine();
  await line.take(at('one')).nearly();
  vi.advanceTimersByTime(59_999);
  const before = brought[1]?.isGivenUp;

  vi.advanceTimersByTime(1);

  expect([before, brought[1]?.isGivenUp]).toEqual([false, true]);
  expect(line.take(at('two'))).not.toBe(brought[1]);
});

it('keeps a piece that was taken', async () => {
  const { line, brought } = filmLine();
  await line.take(at('one')).nearly();
  line.take(at('two'));

  vi.advanceTimersByTime(60_000);

  expect(brought[1]?.isGivenUp).toBe(false);
});
