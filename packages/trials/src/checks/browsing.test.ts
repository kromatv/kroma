import { beforeEach, expect, it } from 'vitest';
import { quickTime } from '../quick-time.fixture';
import { fakeHouse } from '../viewers/house.fixture';
import { FakePhone } from '../viewers/phone.fixture';
import { PhoneViewer } from '../viewers/phone-viewer';
import type { Viewer } from '../viewers/viewer';
import { BROWSING } from './browsing';

quickTime();

let opened: string[];

function viewerSeeing(...texts: readonly string[]): Viewer {
  const viewer = new PhoneViewer(new FakePhone([]), fakeHouse().house);
  const administration = {
    pages: async () => Array.from({ length: 15 }, (_, at) => `/admin/${at}`),
    open: async (page: string) => void opened.push(page),
  };
  return Object.assign(viewer, {
    administration,
    open: async (page: string) => void opened.push(page),
    texts: async () => [...texts],
  });
}

const check = (id: string) => BROWSING.find((each) => each.id === id);

beforeEach(() => {
  opened = [];
});

it('goes through each page of the menu', async () => {
  await check('pages')?.run(viewerSeeing('Movies', 'Paper Boats'));

  expect(opened).toEqual(['Movies', 'Series', 'Genres', 'My list', 'Search']);
});

it('says which page is broken, in its words', async () => {
  const run = check('pages')?.run(viewerSeeing('Movies', 'Something went wrong'));

  await expect(run).rejects.toThrow('Movies says: Something went wrong');
});

it('says which page is empty', async () => {
  const run = check('pages')?.run(viewerSeeing());

  await expect(run).rejects.toThrow('never saw what Movies says, after 10 seconds');
});

it('counts the pages of the administration', async () => {
  const viewer = viewerSeeing('Dashboard', 'Users', 'Movies', 'Series');

  await expect(check('administration')?.run(viewer)).resolves.toBe('15 pages');

  Object.assign(viewer, { administration: { ...viewer.administration, pages: async () => [] } });
  await expect(check('administration')?.run(viewer)).rejects.toThrow('only 0 pages');
});
