import { expect, it } from 'vitest';
import type { Place } from '../apps/phone';
import { quickTime } from '../quick-time.fixture';
import { FakePhone } from './phone.fixture';
import { PhoneSight } from './phone-sight';

quickTime();

const standing = (name: string, y: number, height: number) => ({
  name,
  place: { x: 0, y, width: 60, height },
});

it('presses what is in front when two things have the same name', async () => {
  const phone = new FakePhone(['Play', 'More', 'Play']);

  await new PhoneSight(phone).tap(/^Play$/);

  expect((await new PhoneSight(phone).find(/^Play$/))?.place.y).toBe(100);
  expect(phone.done).toEqual(['tap Play']);
});

it('looks further down the page for what is not on screen', async () => {
  const phone = new FakePhone(['Title']);
  phone.below = ['Cast', 'Ada Marsh'];

  await expect(new PhoneSight(phone).see(/^Ada/)).resolves.toBe('Ada Marsh');

  expect(phone.done).toEqual(['scroll', 'scroll']);
});

it('stops at the end of the page', async () => {
  const phone = new FakePhone(['Title']);
  phone.below = ['Cast'];

  await new PhoneSight(phone).scrollTo(/^Ada/);

  expect(phone.done).toEqual(['scroll', 'scroll']);
});

it('scrolls to a button before it presses it', async () => {
  const phone = new FakePhone(['Title']);
  phone.below = ['Season 2'];

  await new PhoneSight(phone).choose(/^Season/);

  expect(phone.done).toEqual(['scroll', 'tap Season 2']);
});

it('scrolls a title out from under the bar of pages before it presses it', async () => {
  const phone = new FakePhone(['Paper Boats']);
  const bar = ['Home', 'Account'].map((name, at) => ({
    name,
    place: { x: at * 200, y: 700, width: 60, height: 80 },
  }));
  let titleAt = 650;
  phone.things = async () => [
    { name: 'Paper Boats', place: { x: 0, y: titleAt, width: 100, height: 150 } },
    ...bar,
  ];
  phone.scroll = async () => {
    titleAt -= 300;
  };
  const pressed: Place[] = [];
  phone.tap = async (place) => void pressed.push(place);

  await new PhoneSight(phone).choose(/^Paper Boats$/);
  await new PhoneSight(phone).choose(/^Account$/);

  expect(pressed.map(({ y }) => y)).toEqual([350, 700]);
});

it('presses the name of a title that is above the bar of pages, not the one under it', async () => {
  const phone = new FakePhone([]);
  phone.things = async () => [
    standing('Night Harbour, 2020', 400, 260),
    standing('Night Harbour', 720, 40),
    standing('Home', 700, 80),
    standing('Account', 700, 80),
  ];
  const pressed: Place[] = [];
  phone.tap = async (place) => void pressed.push(place);

  await new PhoneSight(phone).choose(/^Night Harbour\b/);

  expect(pressed.map(({ y }) => y)).toEqual([400]);
});

it('says what it never saw', async () => {
  await expect(new PhoneSight(new FakePhone(['Title'])).see(/^Nowhere$/)).rejects.toThrow(
    'never saw "^Nowhere$"',
  );
});
