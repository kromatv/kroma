import { ModuleInfo } from '@kromatv/client/modules';
import { nativeEntryUrl } from '@kromatv/module-sdk';
import { describe, expect, it } from 'vitest';
import {
  dependentNative,
  failingSetupNative,
  notesNative,
  THROWING_NATIVE,
} from './native-bundle.fixture';
import { createNativeModules, type NativeSource, nativeEntries } from './native-modules';
import { nativeSharedScope } from './shared-scope';

interface Listed {
  id: string;
  revision?: string;
  native?: boolean;
  enabled?: boolean;
}

function listing({ id, revision = 'aaaaaaaa', native = true, enabled = true }: Listed): ModuleInfo {
  return ModuleInfo.parse({ id, name: id, enabled, frontend: { revision, native } });
}

function serving(base: string, scripts: Record<string, string>) {
  const listed: { now: ModuleInfo[] } = { now: [] };
  const fetched: string[] = [];
  const source: NativeSource = {
    listModules: () => Promise.resolve(listed.now),
    fetchSource: (url) => {
      fetched.push(url);
      const script = Object.entries(scripts).find(([id]) => url.includes(`/${id}@`))?.[1];
      return script ? Promise.resolve(script) : Promise.reject(new Error(`${url} answered 404`));
    },
    baseUrl: base,
    shared: nativeSharedScope(),
  };
  return { source, listed, fetched };
}

describe('nativeEntries', () => {
  it('keeps the enabled modules that ship a native script, at the address of their revision', () => {
    const entries = nativeEntries(
      [
        listing({ id: 'tv.acme.notes', revision: 'abcdef01' }),
        listing({ id: 'tv.acme.web', native: false }),
        listing({ id: 'tv.acme.off', enabled: false }),
        ModuleInfo.parse({ id: 'tv.acme.headless', name: 'Headless' }),
      ],
      'https://media.example',
    );

    expect(entries).toEqual([
      {
        id: 'tv.acme.notes',
        url: nativeEntryUrl('https://media.example', 'tv.acme.notes', 'abcdef01'),
      },
    ]);
  });
});

describe('createNativeModules', () => {
  it('registers every module whose script loads, with its pages and panels', async () => {
    const { source, listed } = serving('https://a.example', { 'tv.acme.notes': notesNative() });
    listed.now = [listing({ id: 'tv.acme.notes' })];
    const runtime = createNativeModules(source);

    await runtime.load();

    expect(runtime.registry.routes().map((route) => route.path)).toEqual([
      'notes',
      'notes/archive',
    ]);
    expect(runtime.registry.settingsPanels().map((panel) => panel.moduleId)).toEqual([
      'tv.acme.notes',
    ]);
    expect(runtime.failures.size).toBe(0);
  });

  it('skips a module whose script throws and keeps why, while the others load', async () => {
    const { source, listed } = serving('https://b.example', {
      'tv.acme.notes': notesNative(),
      'tv.acme.broken': THROWING_NATIVE,
    });
    listed.now = [listing({ id: 'tv.acme.broken' }), listing({ id: 'tv.acme.notes' })];
    const runtime = createNativeModules(source);

    await runtime.load();

    expect(runtime.registry.order().map((module) => module.id)).toEqual(['tv.acme.notes']);
    expect(runtime.failures.get('tv.acme.broken')).toContain('the host provides no "react-dom"');
  });

  it('skips a script that exports another module than the one listed', async () => {
    const { source, listed } = serving('https://c.example', {
      'tv.acme.notes': notesNative('tv.acme.other'),
    });
    listed.now = [listing({ id: 'tv.acme.notes' })];
    const runtime = createNativeModules(source);

    await runtime.load();

    expect(runtime.registry.order()).toEqual([]);
    expect(runtime.failures.get('tv.acme.notes')).toBe(
      'native.js exports the module "tv.acme.other", not "tv.acme.notes"',
    );
  });

  it('drops a module whose dependency did not load, saying which', async () => {
    const { source, listed } = serving('https://d.example', {
      'tv.acme.child': dependentNative('tv.acme.child', 'tv.acme.parent'),
    });
    listed.now = [listing({ id: 'tv.acme.child' })];
    const runtime = createNativeModules(source);

    await runtime.load();

    expect(runtime.registry.order()).toEqual([]);
    expect(runtime.failures.get('tv.acme.child')).toContain('"tv.acme.parent"');
  });

  it('evaluates a revision once, and again once the module changed', async () => {
    const { source, listed, fetched } = serving('https://e.example', {
      'tv.acme.notes': notesNative(),
    });
    listed.now = [listing({ id: 'tv.acme.notes', revision: '11111111' })];
    const runtime = createNativeModules(source);

    await runtime.load();
    await runtime.load();
    const first = runtime.registry.order()[0];
    listed.now = [listing({ id: 'tv.acme.notes', revision: '22222222' })];
    await runtime.load();

    expect(fetched).toHaveLength(2);
    expect(fetched[1]).toContain('@22222222/');
    expect(runtime.registry.order()[0]).not.toBe(first);
  });

  it('unregisters a module the server no longer lists', async () => {
    const { source, listed } = serving('https://f.example', { 'tv.acme.notes': notesNative() });
    listed.now = [listing({ id: 'tv.acme.notes' })];
    const runtime = createNativeModules(source);
    await runtime.load();

    listed.now = [];
    await runtime.load();

    expect(runtime.registry.order()).toEqual([]);
  });

  it('keeps what it holds when the module list cannot be read', async () => {
    const { source, listed } = serving('https://g.example', { 'tv.acme.notes': notesNative() });
    listed.now = [listing({ id: 'tv.acme.notes' })];
    const runtime = createNativeModules(source);
    await runtime.load();

    source.listModules = () => Promise.reject(new Error('offline'));
    await runtime.load();

    expect(runtime.registry.order().map((module) => module.id)).toEqual(['tv.acme.notes']);
  });

  it('drops everything on dispose, a load still in flight with it, and starts over', async () => {
    const { source, listed, fetched } = serving('https://h.example', {
      'tv.acme.notes': notesNative(),
    });
    listed.now = [listing({ id: 'tv.acme.notes' })];
    const runtime = createNativeModules(source);

    const loading = runtime.load();
    runtime.dispose();
    await loading;
    const dropped = runtime.registry.order();
    await runtime.load();

    expect(dropped).toEqual([]);
    expect(runtime.registry.order()).toHaveLength(1);
    expect(fetched).toHaveLength(1);
  });

  it('loads a module whose setup fails like any other', async () => {
    const { source, listed } = serving('https://i.example', {
      'tv.acme.setup': failingSetupNative('tv.acme.setup'),
    });
    listed.now = [listing({ id: 'tv.acme.setup' })];
    const runtime = createNativeModules(source);

    await runtime.load();

    expect(runtime.registry.order().map((module) => module.id)).toEqual(['tv.acme.setup']);
  });
});
