// Shared Vite config factory for every TV shell (Tizen, webOS, Android TV, ...).
// Two tiers per target: modern (always, here) and legacy (opt-in through
// `legacyChrome`, in legacy-shell.ts).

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
    // One JS + one CSS file: fewer round-trips on a TV's slow connection.
    cssCodeSplit: false,
    cssMinify: 'lightningcss',
    modulePreload: { polyfill: false },
    reportCompressedSize: true,
    // Mangled names make a profile useless (every frame reads `Zt`); never on
    // for a shipped build, since it's bigger and slower to parse.
    sourcemap: PROFILE,
    rolldownOptions: {
      // vite 8 ignores `esbuild.drop`; dropConsole moved to the oxc minifier.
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
      // Letterboxes into a 1920x1080 stage in a desktop browser; off in device
      // mode, where the panel already is that canvas.
      tvFrame({ enabled: !isDevice }),
    ],
    // Packaged TV apps load from a local path: assets must be referenced relatively.
    base: './',
    server: isDevice ? deviceServer(target.port) : devServer(target.port),
    // Down-levels modern CSS (color-mix, oklch) to plain fallbacks. Chrome
    // version is encoded as major << 16.
    css: {
      transformer: 'lightningcss',
      lightningcss: { targets: { chrome: floor << 16 } },
    },
    build: modernOutput(command),
  });
}
