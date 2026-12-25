import { fileURLToPath } from 'node:url';
import { kroma } from '@kromatv/bundler';
import type { UserConfig } from 'vite';
import { legacyFinalize } from '../legacy/legacy-finalize.ts';
import { MINIFY, packagedTvAlias, TV_TIER } from './shell-parts.ts';
import { type LegacyTier, legacyBuild, type TvTarget } from './tv-target.ts';
import { tvShellHead } from './tv-shell-head.ts';

// `import.meta` does not exist in a classic script, and `document.baseURI` resolves the same. The
// marker folds the Shaka branch away, as these engines cannot run it.
const LEGACY_TIER = {
  ...TV_TIER,
  'import.meta.url': 'document.baseURI',
  'globalThis.__KROMA_LEGACY_TIER__': 'true',
};

// Below Chromium 49 there are no custom properties, so the palette takes the values themselves, as
// native does.
const DEEP_TIER = { ...LEGACY_TIER, 'globalThis.__KROMA_DEEP_TIER__': 'true' };

interface EmittedAsset {
  names?: string[];
}

const assetFileNames = ({ names }: EmittedAsset) =>
  names?.[0]?.endsWith('.css') ? 'style.css' : 'assets/[name]-[hash][extname]';

// The stylesheet is in dist/<tier>/ already, so its paths take no prefix.
const builtUrl =
  (dir: string) =>
  (filename: string, { hostType }: { hostType: 'js' | 'css' | 'html' }) =>
    hostType === 'css' ? `./${filename}` : `./${dir}/${filename}`;

function legacyOutput(input: string, dir: string): UserConfig['build'] {
  return {
    target: 'es2015',
    outDir: `dist/${dir}`,
    emptyOutDir: true,
    cssCodeSplit: false,
    cssMinify: false,
    modulePreload: { polyfill: false },
    reportCompressedSize: true,
    rolldownOptions: {
      input,
      output: {
        // Old engines have no module script.
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'index.js',
        assetFileNames,
        minify: MINIFY,
      },
    },
  };
}

/** The legacy tier config (only for targets with the matching floor); run this
 * AFTER the modern build, deep last, then `bun ../tv-build/check-legacy.ts`. */
export function tvShellLegacyConfig(
  shellUrl: string,
  target: TvTarget,
  tier: LegacyTier = 'legacy',
): UserConfig {
  const { dir, entry, chrome, gate } = legacyBuild(target, tier);
  const deep = tier === 'deep';
  const distDir = fileURLToPath(new URL('dist', shellUrl));
  return {
    plugins: [
      kroma({ alias: packagedTvAlias(shellUrl) }),
      tvShellHead(),
      legacyFinalize({ distDir, chrome, dir, deep, gate }),
    ],
    define: deep ? DEEP_TIER : LEGACY_TIER,
    base: './',
    publicDir: false,
    experimental: { renderBuiltUrl: builtUrl(dir) },
    build: legacyOutput(fileURLToPath(new URL(entry, shellUrl)), dir),
  };
}
