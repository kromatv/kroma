import type { StoreModule, StoreRefusal } from '@kromatv/client/modules';
import { describe, expect, it } from 'vitest';
import {
  newestText,
  readableRange,
  refusalText,
  refusedAsInstalled,
  versionRefusalText,
} from '#admin/features/modules/module-refusal';

const t = ((key: string, values?: Record<string, unknown>) =>
  values ? `${key} ${JSON.stringify(values)}` : key) as Parameters<typeof refusalText>[1];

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
    expect(refusalText(entry({ compatible: true }), t)).toBeNull();
  });

  it('names the range and the running version for an engine refusal', () => {
    expect(refusalText(entry({ refusal: engine }), t)).toBe(
      'admin.modulesRefusalEngine {"range":"≥ 0.1.40","serverVersion":"0.1.39"}',
    );
  });

  it('pins the requirement on the update when an older version is installed', () => {
    const pinned = entry({ installedVersion: '0.3.13', updateBlocked: true, refusal: engine });

    expect(refusalText(pinned, t)).toBe(
      'admin.modulesRefusalUpdate {"range":"≥ 0.1.40","serverVersion":"0.1.39","version":"0.4.1"}',
    );
  });

  it('reads a bare version as a floor', () => {
    const bare = entry({ refusal: { ...engine, range: '0.1.40' } });

    expect(refusalText(bare, t)).toContain('"range":"≥ 0.1.40"');
  });

  it('words the schema, native and unknown-engine refusals', () => {
    expect(refusalText(entry({ refusal: { kind: 'schema', built: 1, speaks: 2 } }), t)).toBe(
      'admin.modulesRefusalSchema',
    );
    expect(refusalText(entry({ refusal: { kind: 'native' } }), t)).toBe(
      'admin.modulesRefusalNative',
    );
    expect(refusalText(entry({ refusal: { kind: 'unknownEngine', engine: 'ffmpeg' } }), t)).toBe(
      'admin.modulesRefusalUnknownEngine {"engine":"ffmpeg"}',
    );
  });

  it.each([
    ['unsigned', 'admin.modulesRefusalUnsigned'],
    ['unreadable', 'admin.modulesRefusalSignature'],
    ['mismatched', 'admin.modulesRefusalSignature'],
    ['otherKey', 'admin.modulesRefusalOtherKey'],
  ] as const)('words the refusal of a module whose signature is %s', (problem, key) => {
    const refusal = { kind: 'signature', problem } as const;

    expect(refusalText(entry({ refusal }), t)).toBe(key);
    expect(refusalText(blocked(refusal), t)).toBe(
      'admin.modulesRefusalUpdateSignature {"version":"0.4.1"}',
    );
  });

  it('names the interface a module was built for and the one this server implements', () => {
    const refusal = { kind: 'interface', built: '0.3.0', implements: '0.2.0' } as const;

    expect(refusalText(entry({ refusal }), t)).toBe(
      'admin.modulesRefusalInterface {"built":"0.3.0","implements":"0.2.0"}',
    );
    expect(
      refusalText(entry({ installedVersion: '0.3.13', updateBlocked: true, refusal }), t),
    ).toBe(
      'admin.modulesRefusalUpdateInterface {"built":"0.3.0","implements":"0.2.0","version":"0.4.1"}',
    );
  });

  it('names the database version a module needs and the one this server is at', () => {
    const refusal = { kind: 'coreSchema', needs: '19', has: 18 } as const;

    expect(refusalText(entry({ refusal }), t)).toBe(
      'admin.modulesRefusalCoreSchema {"needs":"19","has":18}',
    );
    expect(
      refusalText(entry({ installedVersion: '0.3.13', updateBlocked: true, refusal }), t),
    ).toBe('admin.modulesRefusalUpdateCoreSchema {"needs":"19","has":18,"version":"0.4.1"}');
  });

  it('names the table this server changed after the module was built', () => {
    const refusal = { kind: 'coreTable', table: 'items', built: 4, changed: 5 } as const;

    expect(refusalText(entry({ refusal }), t)).toBe(
      'admin.modulesRefusalCoreTable {"table":"items","changed":5}',
    );
    expect(
      refusalText(entry({ installedVersion: '0.3.13', updateBlocked: true, refusal }), t),
    ).toBe('admin.modulesRefusalUpdateCoreTable {"table":"items","changed":5,"version":"0.4.1"}');
  });

  it('tells a module made for a newer KROMA from one that needs rebuilding', () => {
    const newer = entry({ refusal: { kind: 'schema', built: 3, speaks: 2 } });

    expect(refusalText(newer, t)).toBe('admin.modulesRefusalSchemaNewer');
  });

  it('names an engine other than the server', () => {
    const other = entry({ refusal: { ...engine, engine: 'ffmpeg', range: '>=6.0.0' } });

    expect(refusalText(other, t)).toBe(
      'admin.modulesRefusalEngineOther {"engine":"ffmpeg","range":"≥ 6.0.0"}',
    );
  });

  it('names the blocked version for every kind of refusal', () => {
    expect(refusalText(blocked({ ...engine, engine: 'ffmpeg' }), t)).toBe(
      'admin.modulesRefusalUpdateEngineOther {"engine":"ffmpeg","range":"≥ 0.1.40","version":"0.4.1"}',
    );
    expect(refusalText(blocked({ kind: 'native' }), t)).toBe(
      'admin.modulesRefusalUpdateNative {"version":"0.4.1"}',
    );
    expect(refusalText(blocked({ kind: 'schema', built: 1, speaks: 2 }), t)).toBe(
      'admin.modulesRefusalUpdateSchema {"version":"0.4.1"}',
    );
    expect(refusalText(blocked({ kind: 'schema', built: 3, speaks: 2 }), t)).toBe(
      'admin.modulesRefusalUpdateSchemaNewer {"version":"0.4.1"}',
    );
    expect(refusalText(blocked({ kind: 'unknownEngine', engine: 'ffmpeg' }), t)).toBe(
      'admin.modulesRefusalUpdateUnknownEngine {"engine":"ffmpeg","version":"0.4.1"}',
    );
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

  it('names the newer version, the server it needs, and the version that runs here', () => {
    const refusal = {
      kind: 'engine',
      engine: 'server',
      range: '>=0.1.39',
      serverVersion: '0.1.38',
    } as const;

    expect(newestText(older({ version: '0.4.2', refusal }), t)).toBe(
      'admin.modulesNewestNeedsServer {"newest":"0.4.2","range":"≥ 0.1.39","serverVersion":"0.1.38","version":"0.4.1"}',
    );
  });

  it('names the newer version, the database version it needs, and the version that runs here', () => {
    const refusal = { kind: 'coreSchema', needs: '19', has: 18 } as const;

    expect(newestText(older({ version: '0.7.0', refusal }), t)).toBe(
      'admin.modulesNewestNeedsCore {"newest":"0.7.0","needs":"19","has":18,"version":"0.4.1"}',
    );
  });

  it('names the newer version alone when it is refused for another reason', () => {
    expect(newestText(older({ version: '0.4.2', refusal: { kind: 'native' } }), t)).toBe(
      'admin.modulesNewestRefused {"newest":"0.4.2","version":"0.4.1"}',
    );
  });
});

function refused(refusal: StoreRefusal | null): string | null {
  return versionRefusalText(
    { version: '0.3.0', compatible: false, reason: 'in words', refusal },
    t,
  );
}

describe('versionRefusalText', () => {
  it('says nothing of a version this server takes', () => {
    expect(versionRefusalText({ version: '0.3.0', compatible: true }, t)).toBeNull();
  });

  it('names the modules that need another version, and a key that changed', () => {
    expect(refused({ kind: 'needed', by: ['Remote', 'Roku'] })).toBe(
      'admin.moduleStore.refusalNeeded {"list":"Remote, Roku"}',
    );
    expect(refused({ kind: 'signature', problem: 'otherThanInstalled' })).toBe(
      'admin.moduleStore.refusalOtherThanInstalled',
    );
  });

  it("falls back to the server's own words for a refusal this client does not know", () => {
    expect(refused(null)).toBe('in words');
  });
});
