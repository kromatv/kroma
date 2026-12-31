import '../quick-time.fixture';
import { expect, it } from 'vitest';
import { FakePhone } from './phone.fixture';
import { PhoneSight } from './phone-sight';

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

it('scrolls to a button before it presses it', async () => {
  const phone = new FakePhone(['Title']);
  phone.below = ['Season 2'];

  await new PhoneSight(phone).choose(/^Season/);

  expect(phone.done).toEqual(['scroll', 'tap Season 2']);
});

it('says what it never saw', async () => {
  await expect(new PhoneSight(new FakePhone(['Title'])).see(/^Nowhere$/)).rejects.toThrow(
    'never saw "^Nowhere$"',
  );
});
