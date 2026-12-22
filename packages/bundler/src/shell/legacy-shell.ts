import { fileURLToPath } from 'node:url';
import { kroma } from '@kromatv/bundler';
import type { UserConfig } from 'vite';
import { legacyFinalize } from '../legacy/legacy-finalize.ts';
import { MINIFY, packagedTvAlias, TV_TIER } from './shell-parts.ts';
import { type LegacyTier, legacyBuild, type TvTarget } from './tv-target.ts';
import { tvShellHead } from './tv-shell-head.ts';

// `import.meta` doesn't exist in a classic script; the IIFE output substitutes
// `{}` for it, so `new URL(asset, import.meta.url)` throws at module init.
// `document.baseURI` resolves the same as the modern tier and exists on every
// engine this tier targets.
//
// The legacy-tier marker folds the html engine's Shaka Player branch to a
// constant, so `inlineDynamicImports` does not bake the whole library into a
// bundle whose engines fail Shaka's support check anyway.
const LEGACY_TIER = {
  ...TV_TIER,
  'import.meta.url': 'document.baseURI',
  'globalThis.__KROMA_LEGACY_TIER__': 'true',
};

// Read by the kit's CSS palette: below M49 there are no custom properties, so a
// token written as `var(--kroma-…)` loses its colour. The tier takes the literal
// values instead, the same branch native already takes.
const DEEP_TIER = { ...LEGACY_TIER, 'globalThis.__KROMA_DEEP_TIER__': 'true' };

interface EmittedAsset {
  names?: string[];
}

const assetFileNames = ({ names }: EmittedAsset) =>
  names?.[0]?.endsWith('.css') ? 'style.css' : 'assets/[name]-[hash][extname]';

// Assets live under dist/<tier>/. JS/HTML resolve against dist/index.html
// (needs the subdirectory); the stylesheet resolves against its own
// dist/<tier>/style.css (the prefix would double up).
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
    // The post-build pass rewrites this stylesheet; legacyFinalize minifies.
    cssMinify: false,
    modulePreload: { polyfill: false },
    reportCompressedSize: true,
    rolldownOptions: {
      input,
      output: {
        // No <script type=module> on old engines: one classic self-contained file.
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
    // appinfo/manifest + icons are already copied into dist/ by the modern build.
    publicDir: false,
    experimental: { renderBuiltUrl: builtUrl(dir) },
    build: legacyOutput(fileURLToPath(new URL(entry, shellUrl)), dir),
  };
}
