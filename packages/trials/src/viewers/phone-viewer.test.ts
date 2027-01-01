import { expect, it } from 'vitest';
import { quickTime } from '../quick-time.fixture';
import { fakeHouse } from './house.fixture';
import { FakePhone } from './phone.fixture';
import { PhoneViewer } from './phone-viewer';

quickTime();

const TO_THE_FORM = {
  'Add a server': ['Server address'],
  enter: ['Email or username', 'Password', 'Invalid credentials'],
};

function viewerOf(phone: FakePhone): PhoneViewer {
  return new PhoneViewer(phone, fakeHouse().house);
}

it('adds the server, then signs in', async () => {
  const phone = new FakePhone(['Add a server'], TO_THE_FORM);
  const viewer = viewerOf(phone);

  await viewer.arrive();
  await viewer.signIn();

  expect(phone.done).toEqual([
    'tap Add a server',
    'tap Server address',
    'type localhost:4040',
    'enter',
    'tap Email or username',
    'erase 20',
    'type Max',
    'tap Password',
    'erase 20',
    'type trial-of-every-app',
    'enter',
  ]);
});

it('types again what a slow phone lost a letter of', async () => {
  const phone = new FakePhone(['Add a server'], TO_THE_FORM);
  phone.letters = (typed) => typed.replace('oc', '');

  await viewerOf(phone).signIn();

  expect(phone.done.slice(2, 6)).toEqual([
    'type localhost:4040',
    'erase 14',
    'type localhost:4040',
    'enter',
  ]);
});

it('gives the words of a refusal, and signs in after it without adding the server again', async () => {
  const phone = new FakePhone(['Add a server'], TO_THE_FORM);
  const viewer = viewerOf(phone);

  await expect(viewer.signInWrong()).resolves.toBe('Invalid credentials');
  await viewer.signIn();

  expect(phone.done.filter((step) => step === 'tap Add a server')).toHaveLength(1);
});

it('opens a page by its link, a second time when the first did nothing', async () => {
  const phone = new FakePhone(['Home'], { 'kroma://films': ['Movies'] });

  await viewerOf(phone).open('Movies');
  await viewerOf(phone).open('Series');

  expect(phone.done).toEqual([
    'follow kroma://films',
    'follow kroma://series',
    'follow kroma://series',
  ]);
});

it('presses the round button of My list, not the word under it', async () => {
  const phone = new FakePhone([]);
  const word = { name: 'My list', place: { x: 0, y: 50, width: 80, height: 12 } };
  const round = { name: 'My list', place: { x: 0, y: 0, width: 48, height: 48 } };
  phone.things = async () => [round, word];
  phone.tap = async (place) => void phone.done.push(`tap ${place.width}`);

  await viewerOf(phone).keep();

  expect(phone.done).toEqual(['tap 48']);
});

it('takes the widest thing for the screen', async () => {
  const phone = new FakePhone([]);
  const wide = { name: 'KROMA', place: { x: 0, y: 0, width: 400, height: 800 } };
  const small = { name: 'Play', place: { x: 0, y: 0, width: 80, height: 40 } };
  const viewer = viewerOf(phone);

  phone.things = async () => [small, wide];
  await expect(viewer.layout()).resolves.toEqual({ screen: wide.place, things: [small, wide] });

  phone.things = async () => [];
  await expect(viewer.layout()).resolves.toMatchObject({ screen: { width: 0 }, things: [] });
});

it('finds its way to the season, the search, the languages, the version and the downloads', async () => {
  const phone = new FakePhone(['Season 1', 'Season 2', 'Search', 'English', 'v0.1.41']);
  const viewer = viewerOf(phone);

  await viewer.season(2);
  await viewer.search('pap');
  await viewer.speak(/^English$/);
  await expect(viewer.version()).resolves.toBe('v0.1.41');
  await viewer.openDownloads();
  await viewer.administration.open('users');
  await viewer.back();

  expect(phone.done).toEqual([
    'tap Season 2',
    'tap Season 2',
    'tap Search',
    'type pap',
    'follow kroma://settings/language',
    'tap English',
    'back',
    'follow kroma://settings',
    'follow kroma://downloads',
    'follow kroma://admin/users',
    'back',
  ]);
});

it('presses a control of the player as often as asked', async () => {
  const phone = new FakePhone(['Pause', 'Forward 10 s']);
  const viewer = viewerOf(phone);

  await viewer.control(/^Forward/, 2);
  await viewer.control(/^Pause$/);

  expect(phone.done).toEqual(['tap Forward 10 s', 'tap Forward 10 s', 'tap Pause']);
  await expect(viewer.watching()).resolves.toBe(true);
});
