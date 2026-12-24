// Finalizes a dual-bundle TV package after the LEGACY vite build, which runs
// after the modern one: the emitted stylesheet and bundle are lowered to the
// tier's Chrome floor, and the last tier built writes the engine gate into
// index.html, so one package serves every generation. Done on the emitted
// files, so the transforms see the final ones whatever the plugin order was.

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { transform } from 'lightningcss';
import postcss from 'postcss';
import type { Plugin } from 'vite';
import { lowerJs, trimCorejs } from './deep-tier.ts';
import { flattenCustomProperties } from './flatten-css.ts';
import { type GateTier, gatedDocument } from './engine-gate.ts';
import { inlineFonts } from './inline-fonts.ts';
import { kromaLegacyCss } from './legacy-css.ts';
import { dedupeAssets } from './shared-assets.ts';

export type { GateTier } from './engine-gate.ts';

type Say = (message: string) => void;

async function downlevelCss(path: string, chrome: number): Promise<void> {
  const shimmed = await postcss([kromaLegacyCss()]).process(readFileSync(path, 'utf8'), {
    from: path,
    map: false,
  });
  const { code } = transform({
    filename: 'style.css',
    code: Buffer.from(shimmed.css),
    minify: true,
    targets: { chrome: chrome << 16 },
  });
  writeFileSync(path, code);
}

/** The one theme a flattened stylesheet can carry, from the shell's own
 *  `<html data-theme>`: resolving the custom properties spends the cascade. */
export function pinnedTheme(html: string): string {
  return /<html[^>]*\sdata-theme="([\w-]+)"/.exec(html)?.[1] ?? 'dark';
}

export interface LegacyFinalizeOptions {
  distDir: string;
  chrome: number;
  /** Subdirectory of dist this tier was built into. */
  dir?: string;
  /** Run the Chromium-47 passes: Babel down-level and custom-property flattening. */
  deep?: boolean;
  /** Tiers to write into index.html's gate. Only the last tier built passes this. */
  gate?: GateTier[];
}

type Tier = LegacyFinalizeOptions & { dir: string };

// Both older tiers import `core-js/stable`, which is every polyfill the library
// has. The deep tier trims it as part of lowering; the other needs no lowering,
// so it is the only thing done to its bundle.
async function lower({ distDir, dir, chrome, deep }: Tier, say: Say): Promise<void> {
  const bundle = join(distDir, dir, 'index.js');
  if (!deep) {
    await trimCorejs(bundle, chrome);
    return;
  }
  const theme = pinnedTheme(readFileSync(join(distDir, 'index.html'), 'utf8'));
  await flattenCustomProperties(join(distDir, dir, 'style.css'), theme);
  await lowerJs(bundle, chrome, { polyfill: true });
  say(`lowered to chromium ${chrome}, theme pinned to ${theme}`);
}

function writeGate(distDir: string, gate: readonly GateTier[], say: Say): void {
  const index = join(distDir, 'index.html');
  writeFileSync(index, gatedDocument(readFileSync(index, 'utf8'), gate));
  const inlined = inlineFonts(distDir);
  if (inlined > 0) {
    say(`inlined ${(inlined / 1024).toFixed(0)} kB of fonts into the CSS`);
  }
}

/** `distDir` = the shell's absolute dist dir; `chrome` = this tier's floor. */
export function legacyFinalize({ dir = 'legacy', ...options }: LegacyFinalizeOptions): Plugin {
  const { distDir, chrome, gate } = options;
  return {
    name: 'kroma-legacy-finalize',
    apply: 'build',
    enforce: 'post',
    async closeBundle() {
      const say = (message: string) => this.info?.(`[${dir}] ${message}`);
      await downlevelCss(join(distDir, dir, 'style.css'), chrome);
      await lower({ ...options, dir }, say);
      if (gate) {
        writeGate(distDir, gate, say);
      }
      const saved = dedupeAssets(distDir, dir);
      if (saved > 0) {
        say(`deduped ${(saved / 1024 / 1024).toFixed(2)} MB shared with the modern tier`);
      }
    },
  };
}
