import { networkInterfaces } from 'node:os';
import { pathToFileURL } from 'node:url';
import type { UserConfig } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lanIp } from './shell-parts';
import { type TvTarget, tvShellConfig, tvShellLegacyConfig } from './shell';

vi.mock('node:os', async (original) => ({
  ...(await original<typeof import('node:os')>()),
  networkInterfaces: vi.fn(() => ({})),
}));

const SHELL = pathToFileURL(`${process.cwd()}/clients/tizen/vite.config.ts`).href;
const TIZEN: TvTarget = {
  platform: 'tizen',
  port: 5174,
  legacyChrome: 63,
  deepLegacyChrome: 47,
  deviceDev: true,
};

const configured = (command: 'serve' | 'build', target = TIZEN) =>
  tvShellConfig(SHELL, target)({ command, mode: 'test' });

const floorOf = (target: TvTarget) => configured('build', target).css?.lightningcss?.targets;

function output({ build }: UserConfig) {
  const { output: one } = build?.rolldownOptions ?? {};
  return Array.isArray(one) ? one[0] : one;
}

function framed({ plugins = [] }: UserConfig): unknown {
  const frame = plugins
    .flat(4)
    .find((plugin) => plugin && 'name' in plugin && plugin.name === 'kroma:tv-frame');
  const hook = frame && 'transformIndexHtml' in frame ? frame.transformIndexHtml : undefined;
  return typeof hook === 'function' ? Reflect.apply(hook, undefined, []) : undefined;
}

const address = (value: string, over = {}) => ({
  address: value,
  family: 'IPv4' as const,
  internal: false,
  netmask: '255.255.255.0',
  mac: '00:00:00:00:00:00',
  cidr: null,
  ...over,
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the modern tier', () => {
  it('ships minified, without its console calls', () => {
    const { build } = configured('build');

    expect(build?.rolldownOptions?.output).toEqual({
      minify: {
        compress: { dropConsole: true, dropDebugger: true },
        mangle: true,
        codegen: true,
      },
    });
  });

  it('is one script and one stylesheet, with no preload shim', () => {
    expect(configured('build').build).toMatchObject({
      target: 'es2020',
      outDir: 'dist',
      cssCodeSplit: false,
      modulePreload: { polyfill: false },
      sourcemap: false,
    });
  });

  it('keeps its names on the dev server', () => {
    expect(configured('serve').build?.rolldownOptions?.output).toEqual({ minify: undefined });
  });

  it('down-levels its CSS to Chrome 99 unless the target asks for less', () => {
    expect(floorOf(TIZEN)).toEqual({ chrome: 99 << 16 });
    expect(floorOf({ ...TIZEN, chromeFloor: 84 })).toEqual({ chrome: 84 << 16 });
  });

  it('draws the television frame around the page of the dev server', () => {
    expect(framed(configured('serve'))).toHaveLength(2);
  });

  it('draws no frame on the television itself', () => {
    vi.stubEnv('KROMA_TV_DEVICE', '1');

    expect(framed(configured('serve'))).toEqual([]);
  });
});

describe('the dev server', () => {
  it('stays on this machine by default', () => {
    expect(configured('serve').server).toEqual({ port: 5174 });
  });

  it('is open to the television it is asked to serve', () => {
    vi.stubEnv('KROMA_TV_DEVICE', '1');
    vi.stubEnv('KROMA_TV_HOST', '192.168.1.9');

    expect(configured('serve').server).toEqual({
      host: true,
      port: 5174,
      hmr: { host: '192.168.1.9', protocol: 'ws' },
    });
  });

  it('stays on this machine for a target with no device mode', () => {
    vi.stubEnv('KROMA_TV_DEVICE', '1');

    expect(configured('serve', { ...TIZEN, deviceDev: false }).server).toEqual({ port: 5174 });
  });
});

describe('the address a television reaches this machine at', () => {
  it('is the first one on the network, never the loopback or an IPv6 one', () => {
    vi.mocked(networkInterfaces).mockReturnValue({
      lo: [address('127.0.0.1', { internal: true })],
      gone: undefined,
      en0: [address('fe80::1', { family: 'IPv6', scopeid: 0 }), address('192.168.1.4')],
    });

    expect(lanIp()).toBe('192.168.1.4');
  });

  it('is unknown off any network', () => {
    vi.mocked(networkInterfaces).mockReturnValue({});

    expect(lanIp()).toBeUndefined();
  });
});

describe('a legacy tier', () => {
  it('builds one classic script from its own entry into its own folder', () => {
    const config = tvShellLegacyConfig(SHELL, TIZEN);

    expect(config.build?.outDir).toBe('dist/legacy');
    expect(config.build?.rolldownOptions?.input).toMatch(/clients\/tizen\/src\/main\.legacy\.ts$/);
    expect(output(config)).toMatchObject({ format: 'iife', entryFileNames: 'index.js' });
  });

  it('leaves its stylesheet whole for the pass that rewrites it', () => {
    const config = tvShellLegacyConfig(SHELL, TIZEN);

    expect(config.publicDir).toBe(false);
    expect(output(config)).toMatchObject({ inlineDynamicImports: true });
    expect(config.build).toMatchObject({
      target: 'es2015',
      emptyOutDir: true,
      cssCodeSplit: false,
      cssMinify: false,
      modulePreload: { polyfill: false },
    });
  });

  it('marks the engines without custom properties apart from the others', () => {
    const deep = 'globalThis.__KROMA_DEEP_TIER__';

    expect(tvShellLegacyConfig(SHELL, TIZEN, 'deep').define).toHaveProperty([deep], 'true');
    expect(tvShellLegacyConfig(SHELL, TIZEN).define).not.toHaveProperty([deep]);
  });

  it('names its stylesheet for the loader, and hashes every other asset', () => {
    const names = output(tvShellLegacyConfig(SHELL, TIZEN))?.assetFileNames;
    const nameOf = (...given: string[]) =>
      typeof names === 'function' && Reflect.apply(names, undefined, [{ names: given }]);

    expect(nameOf('main.css')).toBe('style.css');
    expect(nameOf('logo.png')).toBe('assets/[name]-[hash][extname]');
    expect(nameOf()).toBe('assets/[name]-[hash][extname]');
  });

  it('points at its assets from where each file resolves them', () => {
    const { renderBuiltUrl } = tvShellLegacyConfig(SHELL, TIZEN).experimental ?? {};
    const from = (hostType: 'js' | 'css') =>
      renderBuiltUrl?.('assets/a.png', { type: 'asset', hostId: '', hostType, ssr: false });

    expect(from('css')).toBe('./assets/a.png');
    expect(from('js')).toBe('./legacy/assets/a.png');
  });
});
