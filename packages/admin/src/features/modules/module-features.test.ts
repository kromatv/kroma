import { expect, it } from 'vitest';
import { featuresOf, teamsOf } from '#admin/features/modules/module-features';
import { knownModules } from '#admin/features/modules/module-relations';
import { catalogRow, heldModule } from '#admin/features/modules/module-store.fixture';

const ids = (modules: readonly { id: string }[]) => modules.map(({ id }) => id);

it('says what an installed module lets the server do, switched off or not', () => {
  const known = knownModules(
    [
      heldModule('tv.x.clips', { enabled: false, contributes: [{ point: 'trailer' }] }),
      heldModule('tv.x.notes'),
    ],
    [],
  );

  const { held, offered } = featuresOf(known);

  expect(held.map(({ point, modules }) => [point, ids(modules)])).toEqual([
    ['trailer', ['tv.x.clips']],
  ]);
  expect(offered).toEqual([]);
});

it('offers the modules of the catalog for what no installed one does', () => {
  const known = knownModules(
    [heldModule('tv.x.clips', { contributes: [{ point: 'trailer' }] })],
    [
      catalogRow('tv.x.reels', { contributes: [{ point: 'trailer' }] }),
      catalogRow('tv.x.plex', { contributes: [{ point: 'importer' }] }),
      catalogRow('tv.x.emby', { contributes: [{ point: 'importer' }] }),
      catalogRow('tv.x.old', { compatible: false, contributes: [{ point: 'transcriber' }] }),
    ],
  );

  const { offered } = featuresOf(known);

  expect(offered.map(({ point, modules }) => [point, ids(modules).sort()])).toEqual([
    ['importer', ['tv.x.emby', 'tv.x.plex']],
  ]);
});

it('teams an installed module with the installed ones it counts on', () => {
  const known = knownModules(
    [
      heldModule('tv.x.grab', {
        dependencies: { 'tv.x.scene': '*' },
        consumes: [{ point: 'tv.x.board/pin' }],
      }),
      heldModule('tv.x.scene'),
      heldModule('tv.x.board', { contributes: [{ point: 'tv.x.board/pin' }] }),
    ],
    [catalogRow('tv.x.other', { dependencies: { 'tv.x.scene': '*' } })],
  );

  const teams = teamsOf(known);

  expect(teams.map(({ module, partners }) => [module.id, ids(partners)])).toEqual([
    ['tv.x.grab', ['tv.x.scene', 'tv.x.board']],
  ]);
});
