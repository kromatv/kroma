import { expect, it, vi } from 'vitest';
import { fakePictures } from '../programs.fixture';
import { quickTime } from '../quick-time.fixture';
import { FilmStrip } from './film-strip';
import { FakeTelevision } from './television.fixture';

const SHOT_MS = 300;

quickTime();

/** A film at a moment of its own at each time since the test began, or a black screen. */
function stripOf(filmAt: (ms: number) => number | undefined) {
  const began = Date.now();
  const sinceBegan = () => Date.now() - began;
  const draw = fakePictures(() => {
    const at = filmAt(sinceBegan());
    return at === undefined ? 'Loading' : `00:00:${at.toFixed(1).padStart(4, '0')}`;
  });
  const picture = async (file: string) => {
    await draw(file);
    vi.setSystemTime(Date.now() + SHOT_MS);
  };
  return new FilmStrip(Object.assign(new FakeTelevision({}), { picture }));
}

const nothing = async () => undefined;

it('says where a film went on and how long its picture took', async () => {
  const strip = stripOf((ms) => (ms < 1200 ? 40 + ms / 1000 : 20 + (ms - 1200) / 1000));

  const landing = await strip.jump(nothing);

  strip.close();
  expect(landing.from).toBeCloseTo(40, 0);
  expect(landing.at).toBeCloseTo(20, 0);
  expect(landing.after).toBeCloseTo(1, 0);
  expect(landing.lost).toBeCloseTo(0, 0);
});

it('follows a film sent on twice to the last place', async () => {
  const jumps = [900, 1800];
  const strip = stripOf((ms) => 10 + ms / 1000 + 15 * jumps.filter((at) => ms >= at).length);

  const landing = await strip.jump(nothing);

  strip.close();
  expect(landing.at).toBeGreaterThan(40);
});

it('says where a paused film was moved to, and how long its picture took', async () => {
  const strip = stripOf((ms) => (ms < 900 ? 40 : 30));

  const landing = await strip.jumpPaused(nothing);

  strip.close();
  expect(landing).toMatchObject({ from: 40, at: 30, lost: 0 });
  expect(landing.after).toBeLessThan(1.3);
});

it('does not take a paused film for moved before its picture changed', async () => {
  const strip = stripOf((ms) => (ms < 2500 ? 41 : 42));

  const landing = await strip.jumpPaused(nothing);

  strip.close();
  expect(landing).toMatchObject({ from: 41, at: 42 });
  expect(landing.after).toBeGreaterThan(2);
});

it('tells a film that stands still from one that plays', async () => {
  const held = stripOf(() => 12);
  const playing = stripOf((ms) => 12 + ms / 1000);

  const said = [await held.isHeld(), await playing.isHeld()];

  held.close();
  playing.close();
  expect(said).toEqual([true, false]);
});

it('takes a film far behind its clock for one that was sent back', async () => {
  const strip = stripOf((ms) => (ms < 9000 ? 20 : 20 + (ms - 9000) / 1000));

  const landing = await strip.jump(nothing);

  strip.close();
  expect(landing.from).toBeCloseTo(20, 0);
});

it('waits for the picture of a film just opened', async () => {
  const strip = stripOf((ms) => (ms < 2000 ? undefined : 30 + (ms - 2000) / 1000));

  const landing = await strip.open(nothing);

  strip.close();
  expect(landing.at).toBeCloseTo(30, 0);
  expect(landing.after).toBeGreaterThan(1.9);
});

it('counts a film that came back from its first picture, though a card then covers it', async () => {
  const strip = stripOf((ms) => (Math.abs(ms - 2850) < 2150 ? undefined : 20 + ms / 1000));

  const landing = await strip.open(nothing);

  strip.close();
  expect(landing.after).toBeLessThan(1);
});

it('says how long a film held its picture once it was there', async () => {
  const strip = stripOf((ms) => (ms < 300 ? 50 : 10 + Math.max(0, ms - 2000) / 1000));

  const landing = await strip.jump(nothing);

  strip.close();
  expect(landing.at).toBeCloseTo(10, 0);
  expect(landing.lost).toBeGreaterThan(1);
});

it('says where a film that never went on was last', async () => {
  const strip = stripOf(() => 12);

  await expect(strip.jump(nothing)).rejects.toThrow(
    'never saw the film go on at another moment, after 40 seconds. It was last at 12 seconds',
  );
  strip.close();
});

it('goes by what the app says where the film cannot be seen', async () => {
  const began = Date.now();
  const app = Object.assign(new FakeTelevision({}), { filmUnseen: () => 'no graphics card' });
  const strip = new FilmStrip(app, async () => {
    const ms = Date.now() - began;
    return ms < 600 ? 40 : 200 + ms / 1000;
  });

  const landing = await strip.open(nothing);

  strip.close();
  expect(landing.at).toBeCloseTo(200.6, 0);
  expect(landing.after).toBeCloseTo(0.6, 0);
});
