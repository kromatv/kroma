import { describe, expect, it } from 'vitest';
import {
  type KnownModule,
  knownModules,
  type Relations,
  relationsOf,
} from '#admin/features/modules/module-relations';
import { catalogRow, heldModule } from '#admin/features/modules/module-store.fixture';

const idsOf = (modules: readonly KnownModule[]) => modules.map(({ id }) => id);

function relations(id: string, known: ReadonlyMap<string, KnownModule>): Relations {
  const module = known.get(id);
  if (!module) {
    throw new Error(`${id} is not known`);
  }
  return relationsOf(module, known);
}

describe('knownModules', () => {
  it('holds each module once, as the server and as the catalog know it', () => {
    const held = heldModule('tv.b');
    const listed = catalogRow('tv.b');

    const known = knownModules([held], [listed, catalogRow('tv.a')]);

    expect([...known.keys()]).toEqual(['tv.a', 'tv.b']);
    expect(known.get('tv.b')).toEqual({ id: 'tv.b', installed: held, entry: listed });
  });
});

describe('relationsOf', () => {
  it('names what a module needs, one nobody knows included', () => {
    const vpn = heldModule('tv.vpn', { dependencies: { 'tv.keys': '^1.0.0', 'tv.gone': '*' } });

    const { requires } = relations('tv.vpn', knownModules([vpn, heldModule('tv.keys')], []));

    expect(idsOf(requires)).toEqual(['tv.keys', 'tv.gone']);
  });

  it('works with those it names and are known, and with those that answer it', () => {
    const torrents = catalogRow('tv.torrents', {
      optionalDependencies: { 'tv.scene': '*', 'tv.gone': '*' },
      consumes: [{ point: 'network' }],
    });
    const vpn = catalogRow('tv.vpn', { contributes: [{ point: 'network', id: 'wireguard' }] });

    const known = knownModules([], [torrents, vpn, catalogRow('tv.scene')]);

    expect(idsOf(relations('tv.torrents', known).worksWith)).toEqual(['tv.scene', 'tv.vpn']);
  });

  it('answers a need that names one contribution only with that one', () => {
    const asking = catalogRow('tv.a', { consumes: [{ point: 'network', id: 'tor' }] });
    const vpn = catalogRow('tv.vpn', { contributes: [{ point: 'network', id: 'wireguard' }] });

    const known = knownModules([], [asking, vpn]);

    expect(relations('tv.a', known).worksWith).toEqual([]);
  });

  it('is used by the installed modules that count on it, not by those only listed', () => {
    const vpn = heldModule('tv.vpn', { contributes: [{ point: 'network', id: 'wireguard' }] });
    const router = heldModule('tv.router', { consumes: [{ point: 'network' }] });
    const listed = catalogRow('tv.other', { consumes: [{ point: 'network' }] });

    const { usedBy } = relations('tv.vpn', knownModules([vpn, router], [listed]));

    expect(idsOf(usedBy)).toEqual(['tv.router']);
  });

  it('lists the modules made to add to it once, and not again among those that use it', () => {
    const torrents = heldModule('tv.torrents');
    const engine = catalogRow('tv.engine', {
      contributes: [{ point: 'tv.torrents/download-client', id: 'other' }],
    });
    const seeder = heldModule('tv.seeder', { dependencies: { 'tv.torrents': '*' } });

    const found = relations('tv.torrents', knownModules([torrents, seeder], [engine]));

    expect(idsOf(found.addons)).toEqual(['tv.engine']);
    expect(idsOf(found.usedBy)).toEqual(['tv.seeder']);
  });
});
