import { describe, expect, it } from 'vitest';
import {
  StoreBundleInspection,
  StoreCatalog,
  StoreInstallReport,
  StoreModule,
  StorePlanModule,
  StoreRegistryPreview,
  StoreRegistry,
  StoreVersions,
} from './store';

const ENTRY = {
  id: 'tv.kroma.acquisition',
  name: 'Acquisition',
  version: '0.4.1',
  description: '',
  library: false,
  engines: {},
  dependencies: {},
  optionalDependencies: {},
  contributes: [],
  consumes: [],
  updateAvailable: false,
  compatible: false,
  reason: 'requires a future thing',
  source: 'Official',
};

describe('StoreModule', () => {
  it('reads a refusal kind it does not know as no refusal, keeping the reason', () => {
    const entry = { ...ENTRY, refusal: { kind: 'quantum', flux: 3 } };

    const parsed = StoreModule.parse(entry);

    expect(parsed.refusal).toBeNull();
    expect(parsed.reason).toBe('requires a future thing');
  });

  it('keeps a refusal kind it knows', () => {
    const entry = { ...ENTRY, refusal: { kind: 'native' } };

    const parsed = StoreModule.parse(entry);

    expect(parsed.refusal).toEqual({ kind: 'native' });
  });
});

describe('the versions of a module', () => {
  it('keeps a version it can install and one refused for a reason it does not know', () => {
    const versions = [
      { version: '0.4.0', compatible: true },
      { version: '0.3.0', compatible: false, reason: 'later', refusal: { kind: 'moon' } },
    ];

    const parsed = StoreVersions.parse({ id: 'tv.kroma.vpn', versions });

    expect(parsed.versions).toEqual([versions[0], { ...versions[1], refusal: null }]);
  });
});

describe('what a server says about a Git repository', () => {
  it('reads the refusal of a module the repository does not sign', () => {
    const refusal = { kind: 'signature', problem: 'unsigned' };

    expect(StoreModule.parse({ ...ENTRY, refusal }).refusal).toEqual(refusal);
  });

  it('reads a preview from a server that knows no repository as an ordinary registry', () => {
    const parsed = StoreRegistryPreview.parse({ ok: true, moduleCount: 0, modules: [] });

    expect(parsed).toMatchObject({ repository: false, unsigned: 0 });
  });
});

describe('what a catalog row says about its maker', () => {
  it('keeps the author, the licence, the addresses and the shelf', () => {
    const about = {
      author: 'Acme',
      license: 'MIT',
      repository: 'https://github.com/acme/notes',
      homepage: 'https://acme.test',
      category: 'library',
    };

    expect(StoreModule.parse({ ...ENTRY, ...about })).toMatchObject(about);
  });

  it('reads an address a browser should not open, and a shelf it does not know, as not said', () => {
    const entry = { ...ENTRY, repository: 'javascript:alert(1)', category: 'games' };

    const parsed = StoreModule.parse(entry);

    expect(parsed.repository).toBeNull();
    expect(parsed.category).toBeNull();
  });
});

describe('what a catalog row says a module reaches', () => {
  const ROW = {
    id: 'tv.kroma.torrents',
    name: 'Torrents',
    version: '0.6.33',
    requested: true,
    permissions: { run: ['rqbit', 'curl'] },
    storage: { core: { read: ['users.email', 'downloads'], write: ['downloads'] } },
    settings: { read: ['rqbitPort'] },
    helpers: {
      rqbit: { assets: { 'linux-x86_64': { url: 'https://h/rqbit', sha256: 'ab'.repeat(32) } } },
    },
  };

  it('reads the storage, settings and helpers a plan row carries', () => {
    const parsed = StorePlanModule.parse(ROW);

    expect(parsed.storage?.core?.read).toEqual(['users.email', 'downloads']);
    expect(parsed.settings?.read).toEqual(['rqbitPort']);
    expect(Object.keys(parsed.helpers ?? {})).toEqual(['rqbit']);
  });

  it('reads a row from a server that predates them as not saying', () => {
    const { storage: _s, settings: _t, helpers: _h, ...older } = ROW;

    const parsed = StorePlanModule.parse(older);

    expect(parsed.permissions?.run).toEqual(['rqbit', 'curl']);
    expect(parsed.storage).toBeUndefined();
    expect(parsed.settings).toBeUndefined();
    expect(parsed.helpers).toBeUndefined();
  });

  it('drops a part it cannot read and keeps the rest', () => {
    const row = { ...ENTRY, ...ROW, storage: { core: { read: ['users; DROP'] } }, settings: 'all' };

    const parsed = StoreModule.parse(row);

    expect(parsed.storage).toBeNull();
    expect(parsed.settings).toBeNull();
    expect(parsed.permissions?.run).toEqual(['rqbit', 'curl']);
  });
});

describe('where a module says it shows up', () => {
  const ui = { 'title.actions': [{ id: 'find', label: 'actions.find', call: '/find' }] };
  const contributes = [{ point: 'home-row' }];
  const BUNDLE = { id: 'tv.kroma.subs', name: 'Subtitles', version: '1.0.0' };

  it('reads the places a bundle fills and the points it answers', () => {
    const parsed = StoreBundleInspection.parse({ ...BUNDLE, ui, contributes });

    expect(parsed.ui).toEqual(ui);
    expect(parsed.contributes).toEqual(contributes);
  });

  it('reads a bundle from a server that predates them as not saying', () => {
    const parsed = StoreBundleInspection.parse(BUNDLE);

    expect(parsed.ui).toBeUndefined();
    expect(parsed.contributes).toBeUndefined();
  });

  it('drops places it cannot read and keeps the catalog row', () => {
    const parsed = StoreModule.parse({ ...ENTRY, ui: { 'title.actions': 'find' } });

    expect(parsed.ui).toBeNull();
    expect(parsed.id).toBe('tv.kroma.acquisition');
  });
});

describe('words', () => {
  it('keeps the sentence a module is offered by and its words in each language', () => {
    const translations = {
      fr: { name: 'Accès à distance', tagline: 'Regardez loin de chez vous.' },
    };

    const parsed = StoreModule.parse({ ...ENTRY, tagline: 'Watch away from home.', translations });

    expect(parsed.tagline).toBe('Watch away from home.');
    expect(parsed.translations).toEqual(translations);
  });

  it('reads translations it cannot parse as none, keeping the row', () => {
    const parsed = StoreModule.parse({ ...ENTRY, translations: { French: 'oui' } });

    expect(parsed.translations).toBeNull();
    expect(parsed.id).toBe('tv.kroma.acquisition');
  });
});

describe('StoreCatalog', () => {
  const catalog = {
    schema: 2,
    serverVersion: '0.1.40',
    registryUrl: '',
    registries: [],
    modules: [],
  };

  it('keeps the modules the official registry offers the setup, in its order', () => {
    const parsed = StoreCatalog.parse({ ...catalog, setup: ['tv.kroma.remote', 'tv.kroma.mdns'] });

    expect(parsed.setup).toEqual(['tv.kroma.remote', 'tv.kroma.mdns']);
  });

  it('reads a server that predates the offer as offering nothing', () => {
    expect(StoreCatalog.parse(catalog).setup).toEqual([]);
  });
});

describe('StoreRegistry', () => {
  const row = {
    name: 'Official',
    url: 'https://modules.kroma.tv/registry.json',
    official: true,
    enabled: true,
    moduleCount: 3,
    shadowed: [],
  };

  it('reads a row from a server that predates the community registry as not community', () => {
    expect(StoreRegistry.parse(row).community).toBe(false);
  });

  it('reads the community row as such', () => {
    const parsed = StoreRegistry.parse({ ...row, name: 'Community', community: true });

    expect(parsed.community).toBe(true);
  });
});

describe('StoreInstallReport', () => {
  it('reads the key each installed module is pinned to, and none from an older server', () => {
    const parsed = StoreInstallReport.parse({
      op: 'op-1',
      requested: 'com.example.demo',
      installed: [{ id: 'com.example.demo', signer: 'ed25519-key' }, { id: 'com.example.dep' }],
    });

    expect(parsed.installed.map((m) => m.signer)).toEqual(['ed25519-key', undefined]);
  });
});
