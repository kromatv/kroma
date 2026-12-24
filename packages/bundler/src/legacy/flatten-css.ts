// Custom properties resolved to literals, for the deep legacy tier (see
// `deep-tier.ts`). They are M49, and no down-level pass emits a fallback for
// them, so on a 2017 set every declaration reading one is dropped and the app
// paints unstyled. The shell pins a theme on <html>, so the values are static:
// one flattened stylesheet replaces the cascade that carried them.

import { readFileSync, writeFileSync } from 'node:fs';
import postcss, { list, type Result, type Root, parse as parseCss } from 'postcss';
import customProperties from 'postcss-custom-properties';

const THEME_ATTR = /\[data-theme\s*=\s*["']?([\w-]+)["']?\]/g;
const STEP_ATTR = /\[data-kroma-bp~=["']?[\w-]+["']?\]/g;
const READ = /var\((--[\w-]+)(?:,([^()]*))?\)/g;
const COLOR_SCHEME = /prefers-color-scheme\s*:\s*([\w-]+)/;

// Rewrites one selector for the pinned theme: parts naming another theme drop
// out, parts naming this one lose the attribute, and so does a breakpoint step,
// since a television reaches them all. Returns null when nothing is left, i.e.
// the whole rule belonged to a theme this build does not ship.
function pinSelector(selector: string, theme: string): string | null {
  const kept = list.comma(selector).flatMap((part) => {
    const named = [...part.matchAll(THEME_ATTR)].map((m) => m[1]);
    if (named.some((name) => name !== theme)) {
      return [];
    }
    const bare = part.replace(THEME_ATTR, '').replace(STEP_ATTR, '').trim();
    return [bare === '' ? ':root' : bare];
  });
  return kept.length > 0 ? [...new Set(kept)].join(',') : null;
}

function keepScheme(root: Root, theme: string): void {
  root.walkAtRules('media', (at) => {
    const scheme = COLOR_SCHEME.exec(at.params)?.[1];
    if (scheme === theme) {
      at.replaceWith(at.nodes ?? []);
    } else if (scheme) {
      at.remove();
    }
  });
}

function pinRules(root: Root, theme: string): void {
  root.walkRules((rule) => {
    const pinned = pinSelector(rule.selector, theme);
    if (pinned === null) {
      rule.remove();
    } else {
      rule.selector = pinned;
    }
  });
}

function resolveGapMarkers(root: Root): void {
  const values = new Map<string, string>();
  root.walkDecls(/^--/, (decl) => {
    values.set(decl.prop, decl.value);
  });
  root.walkRules(/var\(--/, (rule) => {
    rule.selector = rule.selector.replace(
      READ,
      (read, name: string, fallback = read) => values.get(name) ?? fallback,
    );
  });
}

// Substitution leaves the definitions behind, including the ones whose value
// is itself a var(). An engine below M49 parses none of them, so they are
// weight at best; dropping them also makes the guard on what is unresolved exact.
function dropDefinitions(root: Result['root']): void {
  root.walkDecls(/^--/, (decl) => {
    decl.remove();
  });
  root.walkRules((rule) => {
    if (rule.nodes.length === 0) {
      rule.remove();
    }
  });
  root.walkAtRules((at) => {
    if (!at.nodes?.length) {
      at.remove();
    }
  });
}

function refuseUnresolved(css: string, path: string): void {
  const left = [...new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]))];
  if (left.length > 0) {
    throw new Error(
      `deep-tier: ${left.length} custom properties unresolved in ${path} (${left.slice(0, 6).join(', ')})`,
    );
  }
}

/** Resolves every `var()` in `path` against `theme`, in place. Throws rather
 * than emit a stylesheet an engine below M49 would drop declarations from. */
export async function flattenCustomProperties(path: string, theme: string): Promise<void> {
  const root = parseCss(readFileSync(path, 'utf8'), { from: path });
  keepScheme(root, theme);
  pinRules(root, theme);
  resolveGapMarkers(root);
  const flat = await postcss([customProperties({ preserve: false })]).process(root, {
    from: path,
    map: false,
  });
  dropDefinitions(flat.root);
  const css = flat.root.toString();
  refuseUnresolved(css, path);
  writeFileSync(path, css);
}
