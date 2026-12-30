import { ModuleInfo } from '@kromatv/client/modules';
import { nativeEntryUrl } from '@kromatv/module-sdk';
import { describe, expect, it, vi } from 'vitest';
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
    shared: nativeSharedScope,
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

async function loaded(base: string, scripts: Record<string, string>) {
  const world = serving(base, scripts);
  world.listed.now = Object.keys(scripts).map((id) => listing({ id }));
  const runtime = createNativeModules(world.source);
  await runtime.load();
  return { ...world, runtime };
}

describe('createNativeModules', () => {
  it('registers every module whose script loads, with its pages and panels', async () => {
    const { runtime } = await loaded('https://a.example', { 'tv.acme.notes': notesNative() });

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
    const { runtime } = await loaded('https://b.example', {
      'tv.acme.notes': notesNative(),
      'tv.acme.broken': THROWING_NATIVE,
    });

    expect(runtime.registry.order().map((module) => module.id)).toEqual(['tv.acme.notes']);
    expect(runtime.failures.get('tv.acme.broken')).toContain('the host provides no "react-dom"');
  });

  it('skips a script that exports another module than the one listed', async () => {
    const { runtime } = await loaded('https://c.example', {
      'tv.acme.notes': notesNative('tv.acme.other'),
    });

    expect(runtime.registry.order()).toEqual([]);
    expect(runtime.failures.get('tv.acme.notes')).toBe(
      'native.js exports the module "tv.acme.other", not "tv.acme.notes"',
    );
  });

  it('drops a module whose dependency did not load, saying which', async () => {
    const { runtime } = await loaded('https://d.example', {
      'tv.acme.child': dependentNative('tv.acme.child', 'tv.acme.parent'),
    });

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

  it('gathers what the scripts share only once there is a script to read it', async () => {
    const shared = vi.fn(nativeSharedScope);
    const { source, listed } = serving('https://g.example', { 'tv.acme.notes': notesNative() });
    const runtime = createNativeModules({ ...source, shared });

    await runtime.load();
    const withNoModule = shared.mock.calls.length;
    listed.now = [listing({ id: 'tv.acme.notes' })];
    await runtime.load();

    expect(withNoModule).toBe(0);
    expect(shared).toHaveBeenCalledOnce();
  });

  it('unregisters a module the server no longer lists', async () => {
    const { runtime, listed } = await loaded('https://f.example', {
      'tv.acme.notes': notesNative(),
    });

    listed.now = [];
    await runtime.load();

    expect(runtime.registry.order()).toEqual([]);
  });

  it('keeps what it holds when the module list cannot be read', async () => {
    const { runtime, source } = await loaded('https://g.example', {
      'tv.acme.notes': notesNative(),
    });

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
    const { runtime } = await loaded('https://i.example', {
      'tv.acme.setup': failingSetupNative('tv.acme.setup'),
    });

    expect(runtime.registry.order().map((module) => module.id)).toEqual(['tv.acme.setup']);
  });
});
