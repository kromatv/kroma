import { describe, expect, it } from 'vitest';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import {
  permissionGroups,
  type PermissionSource,
} from '#admin/shared/module-permissions/module-permissions';
import { StoreCatalog, StoreModule } from '@kromatv/client/modules';
import {
  addedAccess,
  consentOf,
  fromOfficialRegistry,
  installedSource,
  mergeSources,
} from '#admin/shared/module-permissions/module-permissions-sources';
import { declaredSource } from '#admin/shared/module-permissions/module-permissions-declared';
import { englishT } from '#admin/shared/module-permissions/module-permissions.fixture';

const t = englishT();

const BEFORE: PermissionSource = {
  permissions: {
    net: { connect: [{ purpose: 'metadata', to: ['api.themoviedb.org'] }] },
    fs: { read: ['media'] },
  },
  storage: { core: { read: ['users.email'] } },
  official: true,
};

const NOTHING: PermissionSource = { permissions: {} };

describe('declaredSource', () => {
  it('a declaration with storage and no permissions block still shows its storage', () => {
    const source = declaredSource({
      permissions: null,
      storage: { core: { read: ['users.email'], write: ['downloads'] } },
      settings: { read: ['namingCase'] },
      helpers: null,
    });

    expect(permissionGroups(source ?? NOTHING, t).map((g) => g.category)).toEqual([
      'accounts',
      'data',
      'settings',
    ]);
  });

  it('a declaration that says nothing is no source', () => {
    expect(
      declaredSource({ permissions: null, storage: {}, settings: null, helpers: null }),
    ).toBeNull();
  });
});

describe('installedSource', () => {
  it('an installed module with storage and no permissions block still shows its storage', () => {
    const source = installedSource({ storage: { core: { write: ['users'] } } });

    expect(permissionGroups(source ?? NOTHING, t).map((g) => [g.category, g.extended])).toEqual([
      ['accounts', true],
    ]);
  });

  it('an installed module that says nothing is no source', () => {
    expect(installedSource({})).toBeNull();
  });
});

describe('addedAccess', () => {
  it('keeps only what the new version asks for on top of the old one', () => {
    const next: PermissionSource = {
      ...BEFORE,
      permissions: {
        net: {
          connect: [
            { purpose: 'metadata', to: ['api.themoviedb.org'] },
            { purpose: 'peers', to: ['public'] },
          ],
        },
        fs: { read: ['media'], write: ['downloads'] },
        run: ['rqbit'],
      },
      storage: { core: { read: ['users.email', 'users.username'] } },
    };

    const added = permissionGroups(addedAccess(next, BEFORE), t).map(({ category, brief }) => [
      category,
      brief,
    ]);

    expect(added).toEqual([
      ['run', 'Runs rqbit'],
      ['accounts', 'Username'],
      ['files', 'Downloads'],
      ['internet', 'Any website'],
    ]);
  });

  it('adds nothing when the new version asks for what the old one had', () => {
    expect(permissionGroups(addedAccess(BEFORE, BEFORE), t)).toEqual([]);
  });
});

describe('consentOf', () => {
  it('says only what an update adds, and keeps everything for the sheet', () => {
    const installed = [
      {
        id: 'tv.kroma.acquisition',
        permissions: BEFORE.permissions,
        storage: BEFORE.storage,
        origin: { official: true },
      },
    ] as unknown as AdminModule[];
    const row = {
      id: 'tv.kroma.acquisition',
      name: 'Acquisition',
      official: true,
      installedVersion: '0.4.20',
      permissions: { ...BEFORE.permissions, run: ['curl'] },
    };

    const consent = consentOf([row], row.id, installed);

    expect(consent.updating).toBe(true);
    expect(consent.unofficial).toBe(0);
    expect(
      permissionGroups(consent.entries[0]?.source ?? BEFORE, t).map((g) => g.category),
    ).toEqual(['run']);
    expect(permissionGroups(consent.sheet[0]?.source ?? BEFORE, t).map((g) => g.category)).toEqual([
      'run',
      'files',
      'internet',
    ]);
  });
});

const entry = (row: Record<string, unknown>) =>
  StoreModule.parse({
    id: 'tv.test.remote',
    name: 'Remote access',
    version: '1.0.0',
    description: 'Public HTTPS access',
    library: false,
    dependencies: {},
    optionalDependencies: {},
    contributes: [],
    consumes: [],
    updateAvailable: false,
    compatible: true,
    ...row,
  });
const registry = (name: string, row: { official: boolean }) => ({
  name,
  url: `https://${name}.test/catalog.json`,
  enabled: true,
  moduleCount: 1,
  shadowed: [],
  ...row,
});
const CATALOG = StoreCatalog.parse({
  schema: 1,
  serverVersion: '0.9.0',
  registryUrl: 'https://kroma.test/catalog.json',
  modules: [],
  registries: [registry('kroma', { official: true }), registry('friends', { official: false })],
});

describe('fromOfficialRegistry', () => {
  it('takes a row marked official at its word', () => {
    expect(fromOfficialRegistry(CATALOG, entry({ official: true, source: 'friends' }))).toBe(true);
  });

  it('finds the official registry by the name the row came from', () => {
    expect(fromOfficialRegistry(CATALOG, entry({ source: 'kroma' }))).toBe(true);
  });

  it('refuses a row from another registry', () => {
    expect(fromOfficialRegistry(CATALOG, entry({ source: 'friends' }))).toBe(false);
  });
});

describe('mergeSources', () => {
  it('declares what every module declares, each line once', () => {
    const merged = mergeSources([
      BEFORE,
      {
        permissions: {
          net: { host: true, discovery: ['mdns'], listen: [{ purpose: 'web', port: 8080 }] },
          fs: { read: ['media'], write: ['downloads'] },
          run: ['ffmpeg'],
          env: ['TZ'],
        },
        settings: { read: ['namingCase'] },
      },
      NOTHING,
    ]);

    expect(merged.permissions).toEqual({
      net: {
        connect: [{ purpose: 'metadata', to: ['api.themoviedb.org'] }],
        listen: [{ purpose: 'web', port: 8080 }],
        discovery: ['mdns'],
        host: true,
      },
      fs: { read: ['media'], write: ['downloads'] },
      run: ['ffmpeg'],
      env: ['TZ'],
    });
    expect(merged.storage).toEqual({ core: { read: ['users.email'], write: [] } });
    expect(merged.settings).toEqual({ read: ['namingCase'], write: [] });
  });
});
