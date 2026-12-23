import { hashOf } from './compile.ts';
import type { RuleSheet } from './sheet.ts';

const TOKENS_MARKER = '--kroma-bg:';

const ASSET_NAMES = 'assets/[name]-[hash][extname]';

export interface NamedAsset {
  source?: unknown;
}

export interface BundleAsset extends NamedAsset {
  type: string;
  fileName: string;
}

export type AssetNames = string | ((asset: NamedAsset) => string);

// A minified sheet arrives as bytes, an unminified one as text.
function textOf(source: unknown): string | null {
  if (typeof source === 'string') {
    return source;
  }
  return source instanceof Uint8Array ? new TextDecoder().decode(source) : null;
}

function tokenSheetText({ source }: NamedAsset): string | null {
  const text = textOf(source);
  return text?.includes(TOKENS_MARKER) ? text : null;
}

/** The bundler's asset names, with the token stylesheet's carrying a hash of
 *  the rules that will land in it: its own is taken before they do. */
export function assetNames(
  rules: RuleSheet,
  names: AssetNames = ASSET_NAMES,
): (asset: NamedAsset) => string {
  return (asset) => {
    const name = typeof names === 'function' ? names(asset) : names;
    if (rules.size === 0 || tokenSheetText(asset) === null) {
      return name;
    }
    return name.replace('[hash]', `${hashOf(rules.toCss())}-[hash]`);
  };
}

/** Appends the rules to every token stylesheet of a bundle, and tells whether
 *  it held one. */
export function landRules(rules: RuleSheet, bundle: Record<string, BundleAsset>): boolean {
  const css = rules.toCss();
  let hasLanded = false;
  for (const file of Object.values(bundle)) {
    const isStylesheet = file.type === 'asset' && file.fileName.endsWith('.css');
    const text = isStylesheet ? tokenSheetText(file) : null;
    if (text !== null) {
      file.source = `${text}\n${css}\n`;
      hasLanded = true;
    }
  }
  return hasLanded;
}
