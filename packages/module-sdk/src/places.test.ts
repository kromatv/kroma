import { ModuleInfo } from '@kromatv/client/modules';
import { expect, it } from 'vitest';
import { arrangedIn } from './places';

const entry = (moduleId: string) => ({ moduleId });

const listed = (id: string, places?: Record<string, unknown>) =>
  ModuleInfo.parse({ id, name: id, places });

it('keeps every entry in the order they came where the admin arranged nothing', () => {
  const entries = [entry('tv.x.b'), entry('tv.x.a')];

  expect(arrangedIn('requests.detail', entries, [listed('tv.x.a'), listed('tv.x.b')])).toEqual(
    entries,
  );
});

it('puts the modules the admin ordered first, in their order, then the rest as they came', () => {
  const modules = [
    listed('tv.x.a', { 'requests.detail': { rank: 1 } }),
    listed('tv.x.c', { 'requests.detail': { rank: 0 }, 'library.upgrades': { hidden: true } }),
  ];
  const entries = ['tv.x.a', 'tv.x.b', 'tv.x.c', 'tv.x.d'].map(entry);

  const arranged = arrangedIn('requests.detail', entries, modules);

  expect(arranged.map(({ moduleId }) => moduleId)).toEqual([
    'tv.x.c',
    'tv.x.a',
    'tv.x.b',
    'tv.x.d',
  ]);
});

it('leaves out a module the admin hid in that place only', () => {
  const modules = [listed('tv.x.a', { 'library.upgrades': { hidden: true } })];

  expect(arrangedIn('library.upgrades', [entry('tv.x.a')], modules)).toEqual([]);
  expect(arrangedIn('requests.detail', [entry('tv.x.a')], modules)).toEqual([entry('tv.x.a')]);
});
