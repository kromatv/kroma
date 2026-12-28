import type { StoreModule, StoreRefusal } from '@kromatv/client/modules';
import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import {
  newestText,
  readableRange,
  refusalText,
  refusedAsInstalled,
} from '#admin/features/modules/module-refusal';

const t = createTranslator('en');

const entry = (over: Partial<StoreModule>): StoreModule => ({
  id: 'tv.kroma.acquisition' as StoreModule['id'],
  name: 'Acquisition',
  version: '0.4.1',
  description: '',
  library: false,
  widensPermissions: false,
  official: true,
  engines: {},
  dependencies: {},
  optionalDependencies: {},
  contributes: [],
  consumes: [],
  updateAvailable: false,
  updateBlocked: false,
  compatible: false,
  source: 'Official',
  ...over,
});

const engine = {
  kind: 'engine',
  engine: 'server',
  range: '>=0.1.40',
  serverVersion: '0.1.39',
} as const;

const blocked = (refusal: StoreModule['refusal']) =>
  entry({ installedVersion: '0.3.13', updateBlocked: true, refusal });

describe('refusalText', () => {
  it('says nothing for an entry this server can take', () => {
    expect(refusalText(entry({ compatible: true, reason: 'in words' }), t)).toBeNull();
  });

  it.each<[string, StoreRefusal, [alone: string, ofUpdate: string]]>([
    [
      'the server it needs and the one that runs',
      engine,
      [
        'Needs server ≥ 0.1.40, this one runs 0.1.39',
        'v0.4.1 needs server ≥ 0.1.40, this one runs 0.1.39',
      ],
    ],
    [
      'a bare version as a floor',
      { ...engine, range: '0.1.40' },
      [
        'Needs server ≥ 0.1.40, this one runs 0.1.39',
        'v0.4.1 needs server ≥ 0.1.40, this one runs 0.1.39',
      ],
    ],
    [
      'an engine other than the server',
      { ...engine, engine: 'ffmpeg', range: '>=6.0.0' },
      ['Needs ffmpeg ≥ 6.0.0', 'v0.4.1 needs ffmpeg ≥ 6.0.0'],
    ],
    [
      'an engine this server cannot check',
      { kind: 'unknownEngine', engine: 'ffmpeg' },
      [
        'Needs ffmpeg, which this server cannot check',
        'v0.4.1 needs ffmpeg, which this server cannot check',
      ],
    ],
    [
      'a format that is too old',
      { kind: 'schema', built: 1, speaks: 2 },
      [
        'Built for an older module format, it needs rebuilding',
        'v0.4.1 was built for an older module format, it needs rebuilding',
      ],
    ],
    [
      'a format made for a newer KROMA',
      { kind: 'schema', built: 3, speaks: 2 },
      [
        'Made for a newer KROMA, update this server to install it',
        'v0.4.1 was made for a newer KROMA, update this server to take it',
      ],
    ],
    [
      'the interface it was built for and the one this server implements',
      { kind: 'interface', built: '0.3.0', implements: '0.2.0' },
      [
        'Built for module interface 0.3.0, this server implements 0.2.0',
        'v0.4.1 was built for module interface 0.3.0, this server implements 0.2.0',
      ],
    ],
    [
      'the database version it needs and the one this server is at',
      { kind: 'coreSchema', needs: '19', has: 18 },
      [
        'Needs the server database at version 19, this one is at 18',
        'v0.4.1 needs the server database at version 19, this one is at 18',
      ],
    ],
    [
      'the table this server changed since',
      { kind: 'coreTable', table: 'items', built: 4, changed: 5 },
      [
        'Built before this server changed its items table (database version 5), it needs rebuilding',
        'v0.4.1 was built before this server changed its items table (database version 5), it needs rebuilding',
      ],
    ],
    [
      'a native build',
      { kind: 'native' },
      [
        'A native build, which this server no longer runs',
        'v0.4.1 is a native build, which this server no longer runs',
      ],
    ],
    [
      'the modules that need another version',
      { kind: 'needed', by: ['Remote', 'Roku'] },
      ["Doesn't work with Remote, Roku", "Doesn't work with Remote, Roku"],
    ],
  ])('names %s, of the entry or of its update', (_, refusal, said) => {
    expect([entry({ refusal }), blocked(refusal)].map((m) => refusalText(m, t))).toEqual(said);
  });

  it.each([
    ['unsigned', "Not signed, and this registry's modules must be"],
    ['unreadable', "Its signature doesn't match, so it may have been altered"],
    ['mismatched', "Its signature doesn't match, so it may have been altered"],
    ['otherKey', "Signed with another key than this registry's"],
    ['otherThanInstalled', "Not signed with the installed version's key"],
  ] as const)('words the refusal of a module whose signature is %s', (problem, alone) => {
    const refusal = { kind: 'signature', problem } as const;

    expect(refusalText(entry({ refusal }), t)).toBe(alone);
    expect(refusalText(blocked(refusal), t)).toBe('v0.4.1 has no signature this server can trust');
  });

  it('words what stands between one version of a module and this server', () => {
    const version = { version: '0.3.0', compatible: false, refusal: { kind: 'native' } } as const;

    expect(refusalText(version, t)).toBe('A native build, which this server no longer runs');
  });

  it('says nothing about a catalog version older than the installed one', () => {
    const behind = entry({ installedVersion: '0.5.0', refusal: engine });

    expect(refusalText(behind, t)).toBeNull();
  });

  it('falls back to the reason from a server that sends no refusal', () => {
    expect(refusalText(entry({ reason: 'requires server >=9' }), t)).toBe('requires server >=9');
    expect(refusalText(entry({}), t)).toBeNull();
  });

  it('tells a version already installed that this server refuses from one it takes', () => {
    const held = { installedVersion: '0.4.1' };

    expect(refusedAsInstalled(entry(held))).toBe(true);
    expect(refusedAsInstalled(entry({ ...held, compatible: true }))).toBe(false);
  });
});

describe('readableRange', () => {
  it.each([
    ['0.1.40', '≥ 0.1.40'],
    [' 0.1.40-canary.3 ', '≥ 0.1.40-canary.3'],
    ['0.1.40+build.7', '≥ 0.1.40+build.7'],
    ['>= 0.1.40', '≥ 0.1.40'],
    ['>=0.1.40 <= 0.2.0', '≥ 0.1.40 ≤ 0.2.0'],
    ['^0.3.0', '^0.3.0'],
  ])('reads %j as %j', (range, readable) => {
    expect(readableRange(range)).toBe(readable);
  });
});

const older = (newest: StoreModule['newest']) =>
  entry({ version: '0.4.1', compatible: true, newest });

describe('newestText', () => {
  it('says nothing for an entry that is the newest version', () => {
    expect(newestText(entry({ compatible: true }), t)).toBeNull();
  });

  it.each<[string, StoreRefusal, string]>([
    ['the server', engine, 'server ≥ 0.1.40, this one runs 0.1.39'],
    [
      'the database version',
      { kind: 'coreSchema', needs: '19', has: 18 },
      'the server database at version 19, this one is at 18',
    ],
  ])(
    'names the newer version, %s it needs, and the version that runs here',
    (_, refusal, needs) => {
      expect(newestText(older({ version: '0.4.2', refusal }), t)).toBe(
        `v0.4.2 needs ${needs}. v0.4.1 is the newest that runs here.`,
      );
    },
  );

  it.each<StoreRefusal>([{ kind: 'native' }, { ...engine, engine: 'ffmpeg' }])(
    'names the newer version alone when it is refused for another reason: %o',
    (refusal) => {
      expect(newestText(older({ version: '0.4.2', refusal }), t)).toBe(
        'v0.4.2 does not run on this server. v0.4.1 is the newest that does.',
      );
    },
  );
});
