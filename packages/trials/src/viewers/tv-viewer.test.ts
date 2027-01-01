import { expect, it } from 'vitest';
import { fakePictures } from '../programs.fixture';
import { quickTime } from '../quick-time.fixture';
import { fakeHouse } from './house.fixture';
import { FakeTelevision } from './television.fixture';
import { TvViewer } from './tv-viewer';

quickTime();

const MENU = ['Home', 'Movies', 'Search', 'Max'];
const PAGES = {
  Home: [MENU, ['Play']],
  Movies: [MENU, ['Paper Boats']],
  Search: [['A', 'P']],
  Max: [['Language', 'About']],
  About: [['v0.1.41']],
  Language: [['English', 'Français']],
};

function viewerOf(tv: FakeTelevision): TvViewer {
  return new TvViewer(tv, { ...fakeHouse().house, owner: tv.owner() });
}

it('goes back to the menu before it opens another page', async () => {
  const tv = new FakeTelevision(PAGES, 'Search');

  await viewerOf(tv).open('Movies');

  expect(tv.done).toEqual(['Back', 'Right', 'Enter']);
  await expect(viewerOf(tv).texts()).resolves.toContain('Paper Boats');
});

it('gives up when Back never leads to the menu', async () => {
  const tv = new FakeTelevision({ Home: [['Play']] });

  await expect(viewerOf(tv).open('Movies')).rejects.toThrow('the way back never led to the menu');
});

it('types letter by letter on the keyboard of the search', async () => {
  const tv = new FakeTelevision(PAGES, 'Search');

  await viewerOf(tv).search('pap');

  expect(tv.done).toEqual(['Right', 'Enter', 'Left', 'Enter', 'Right', 'Enter']);
});

it('leaves the letters to a television that draws its own', async () => {
  const written: string[] = [];
  const search = async (letters: string) => void written.push(letters);
  const tv = Object.assign(new FakeTelevision(PAGES, 'Search'), { search });

  await viewerOf(tv).search('pap');

  expect([written, tv.done]).toEqual([['pap'], []]);
});

it('reads the home of an older version off its picture', async () => {
  const picture = fakePictures(() => 'KROMA Home Movies Series');
  const tv = Object.assign(new FakeTelevision({}), { picture });

  await expect(viewerOf(tv).seeOlderHome(1000)).resolves.toBe('Movies');
});

it('reads the version on the page that says it', async () => {
  const tv = new FakeTelevision(PAGES);

  await expect(viewerOf(tv).version()).resolves.toBe('v0.1.41');
});

it('changes the language from the page of the account', async () => {
  const tv = new FakeTelevision(PAGES);
  const viewer = viewerOf(tv);

  await viewer.speak(/^Français$/);

  expect(tv.done.slice(-3)).toEqual(['Right', 'Enter', 'Back']);
});

it('shows the controls of the player, and presses one as often as asked', async () => {
  const tv = new FakeTelevision({ Home: [['Seek bar'], ['Pause', 'Forward 10 s']] });
  tv.loseFrame();
  const viewer = viewerOf(tv);

  await tv.press('Down');
  await viewer.control(/^Forward/, 2);

  expect(tv.done.slice(-2)).toEqual(['Enter', 'Enter']);
  await expect(viewer.watching()).resolves.toBe(true);
});

it('moves the film along its bar by nine steps of ten seconds', async () => {
  const tv = new FakeTelevision({ Home: [['Seek bar'], ['Pause']] });

  const aim = await viewerOf(tv).slide({ from: 404, to: 120, of: 600 });

  expect(aim).toEqual({ by: -90 });
  expect(tv.done.slice(-9)).toEqual(Array.from({ length: 9 }, () => 'Left'));
});

it('goes on with the film before it presses a control under the card that asks', async () => {
  const controls = [['Seek bar'], ['Pause', 'Forward 10 s']];
  const tv = new FakeTelevision({ Home: [['Restart', 'Resume'], ...controls], Resume: controls });

  await viewerOf(tv).control(/^Forward/);

  expect(tv.done).toEqual(['Right', 'Enter', 'Up', 'Down', 'Right', 'Enter']);
});
