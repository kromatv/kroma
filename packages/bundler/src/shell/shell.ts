import { kroma } from '@kromatv/bundler';
import type { ConfigEnv, UserConfig } from 'vite';
import { lanIp, MINIFY, packagedTvAlias, TV_TIER, tvAlias } from './shell-parts.ts';
import { tvFrame } from './tv-frame.ts';
import { tvShellHead } from './tv-shell-head.ts';
import type { TvTarget } from './tv-target.ts';

export { tvShellLegacyConfig } from './legacy-shell.ts';
export type { LegacyTier, TvTarget } from './tv-target.ts';

const PROFILE = process.env.KROMA_PROFILE === '1';

const devServer = (port: number): UserConfig['server'] => ({ port });

const deviceServer = (port: number): UserConfig['server'] => ({
  host: true,
  port,
  hmr: { host: lanIp(), protocol: 'ws' },
});

function modernOutput(command: ConfigEnv['command']): UserConfig['build'] {
  return {
    target: 'es2020',
    outDir: 'dist',
    // One script and one stylesheet: fewer trips for a television.
    cssCodeSplit: false,
    cssMinify: 'lightningcss',
    modulePreload: { polyfill: false },
    reportCompressedSize: true,
    // Only for a profile, where mangled names are useless.
    sourcemap: PROFILE,
    rolldownOptions: {
      // vite 8 ignores `esbuild.drop`.
      output: { minify: command === 'build' && !PROFILE ? MINIFY : undefined },
    },
  };
}

export function tvShellConfig(shellUrl: string, target: TvTarget) {
  const isDevice = target.deviceDev === true && process.env.KROMA_TV_DEVICE === '1';
  const floor = target.chromeFloor ?? 99;
  return ({ command }: ConfigEnv): UserConfig => ({
    define: TV_TIER,
    plugins: [
      kroma({
        mdx: true,
        alias: command === 'build' ? packagedTvAlias(shellUrl) : tvAlias(shellUrl),
      }),
      tvShellHead(),
      // A 1920x1080 stage in a desktop browser; a device is that size already.
      tvFrame({ enabled: !isDevice }),
    ],
    // A packaged app loads from a local path.
    base: './',
    server: isDevice ? deviceServer(target.port) : devServer(target.port),
    // A Chrome version is written as major << 16.
    css: {
      transformer: 'lightningcss',
      lightningcss: { targets: { chrome: floor << 16 } },
    },
    build: modernOutput(command),
  });
}
