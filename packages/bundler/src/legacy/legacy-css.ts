// Legacy-engine CSS compat (old webOS: Chromium 53-94). A PostCSS plugin that
// rewrites the modern CSS the design system emits into equivalents those
// engines execute:
//
//  - flex `gap` (Chrome 84) -> a one-class rule keeps its gap and gains a
//    marker the runtime shim (flex-gaps.ts) lays out by flex direction, which
//    a stylesheet cannot know. Any other selector gets the negative-margin
//    technique: the container pulls -gap/2 per axis, every child pushes +gap/2.
//  - `aspect-ratio` (Chrome 88) -> a `::before` strut with percentage
//    padding-bottom (resolves against width), which also centres in-flow
//    children of flex tiles the way aspect-ratio does.
//  - bare `display: grid` is dropped, since Chromium 53 ignores it anyway.
//  - an absolutely positioned `<button>` pinned by opposite zero insets gets an
//    explicit 100% size: before Chromium 88 a button's auto width fits its
//    content even with `left` and `right` both set, so a pressable laid over a
//    picture (the player stage, an up-next card) came out zero wide.

import { type Declaration, type Plugin, type Root, type Rule, rule as cssRule } from 'postcss';
import { GAP_MARKER } from '../gaps/gap-marker.ts';

const RATIO = /(?=(\d+(?:\.\d+)?))\1\s*\/\s*(\d+(?:\.\d+)?)/;

// Split a CSS value on top-level whitespace (never inside parentheses).
function splitSpace(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of value.trim()) {
    if (ch === '(') {
      depth += 1;
    }
    if (ch === ')') {
      depth -= 1;
    }
    if (/\s/.test(ch) && depth === 0) {
      if (cur) {
        parts.push(cur);
      }
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur) {
    parts.push(cur);
  }
  return parts;
}

// Half of a CSS length as a calc(), sign '' (positive) or '-' (negative).
function half(value: string, sign: '' | '-'): string {
  const inner = value.startsWith('calc(') && value.endsWith(')') ? value.slice(5, -1) : value;
  return `calc((${inner}) * ${sign}.5)`;
}

// All `--aspect-*`-style custom properties whose value is a `W / H` ratio.
function collectRatioVars(root: Root): Map<string, string> {
  const map = new Map<string, string>();
  root.walkDecls(/^--/, (d) => {
    if (RATIO.test(d.value)) {
      map.set(d.prop, d.value);
    }
  });
  return map;
}

function declsOf(root: Root, prop: string | RegExp): Declaration[] {
  const decls: Declaration[] = [];
  root.walkDecls(prop, (decl) => {
    decls.push(decl);
  });
  return decls;
}

const VIA_VAR = /^var\((--[\w-]+)\)$/;
const ONE_NUMBER = /^\d+(?:\.\d+)?$/;

function strutPercent(value: string, ratios: ReadonlyMap<string, string>): number | null {
  const raw = value.trim();
  const written = ratios.get(VIA_VAR.exec(raw)?.[1] ?? '') ?? raw;
  const [, width, height = '1'] =
    RATIO.exec(written) ?? (ONE_NUMBER.test(written) ? [written, written] : []);
  return width === undefined ? null : Math.round((Number(height) / Number(width)) * 10000) / 100;
}

// `aspect-ratio: W/H` -> `S::before { padding-bottom: H/W% }` strut. A ratio
// nothing resolves is left as written, and the compat check flags it.
function shimAspect(root: Root, ratios: ReadonlyMap<string, string>): void {
  for (const decl of declsOf(root, 'aspect-ratio')) {
    const rule = decl.parent;
    const percent = strutPercent(decl.value, ratios);
    if (rule?.type !== 'rule' || percent === null) {
      continue;
    }
    const strut = rule.cloneAfter({
      selectors: rule.selectors.map((s) => `${s}::before`),
    });
    strut.removeAll();
    strut.append(
      { prop: 'content', value: '""' },
      { prop: 'display', value: 'block' },
      { prop: 'padding-bottom', value: `${percent}%` },
    );
    decl.remove();
    if (rule.nodes.length === 0) {
      rule.remove();
    }
  }
}

const ONE_CLASS = /^\.[\w-]+$/;

type Gaps = readonly [row: string | null, column: string | null];

function gapsOf({ prop, value }: Declaration): Gaps {
  const [first = value, second = first] = splitSpace(value);
  const column = prop === 'gap' ? second : first;
  return [prop === 'column-gap' ? null : first, prop === 'row-gap' ? null : column];
}

// The marker matches nothing, and its one declaration keeps a minifier from
// dropping it.
function markGap(rule: Rule, [row, column]: Gaps): void {
  const marker = rule.cloneAfter({
    selectors: [`${rule.selector}[${GAP_MARKER}="${row ?? ''}|${column ?? ''}"]`],
  });
  marker.removeAll();
  marker.append({ prop: 'order', value: '0' });
}

function marginsFor([row, column]: Gaps, sign: '' | '-'): Array<{ prop: string; value: string }> {
  const sides = { top: row, bottom: row, left: column, right: column };
  return Object.entries(sides).flatMap(([side, gap]) =>
    gap === null ? [] : [{ prop: `margin-${side}`, value: half(gap, sign) }],
  );
}

// flex `gap` on any other selector -> container -gap/2 margins + a `S > *`
// child rule with +gap/2.
function marginGap(rule: Rule, decl: Declaration, gaps: Gaps): void {
  const childRule = rule.cloneAfter({
    selectors: rule.selectors.map((s) => `${s} > *`),
  });
  childRule.removeAll();
  childRule.append(...marginsFor(gaps, ''));
  decl.replaceWith(...marginsFor(gaps, '-'));
}

function shimGap(root: Root): void {
  for (const decl of declsOf(root, /^(gap|column-gap|row-gap)$/)) {
    const rule = decl.parent;
    if (rule?.type !== 'rule') {
      continue;
    }
    if (ONE_CLASS.test(rule.selector)) {
      markGap(rule, gapsOf(decl));
    } else {
      marginGap(rule, decl, gapsOf(decl));
    }
  }
}

// Drop bare `display: grid|inline-grid`. Chromium 53 ignores the declaration
// anyway (the element stays block), so removing it just makes the 87/94 legacy
// engines behave identically. Real grid LAYOUTS (grid-template*, grid-column,
// ...) are not silently fixed - the compat check fails the build.
function stripGridDisplay(root: Root): void {
  const grids = declsOf(root, 'display').filter(({ value }) =>
    /^(inline-)?grid$/.test(value.trim()),
  );
  for (const grid of grids) {
    const rule = grid.parent;
    grid.remove();
    if (rule?.nodes.length === 0) {
      rule.remove();
    }
  }
}

const ATOMIC = /^\.([\w-]+)$/;
const ZERO = /^0(px|%)?$/;

function pinOf({ prop, value }: Declaration): string | null {
  const set = value.trim();
  if (prop === 'position') {
    return `position:${set}`;
  }
  return ZERO.test(set) ? `${prop}:0` : null;
}

function atomicClasses(root: Root): Map<string, string[]> {
  const byDecl = new Map<string, string[]>();
  root.walkRules((r: Rule) => {
    const name = ATOMIC.exec(r.selector)?.[1];
    const [only, ...others] = r.nodes;
    const pin = only?.type === 'decl' && others.length === 0 ? pinOf(only) : null;
    if (name && pin) {
      byDecl.set(pin, [...(byDecl.get(pin) ?? []), name]);
    }
  });
  return byDecl;
}

const PINNED = [
  { from: 'left:0', to: 'right:0', size: 'width' },
  { from: 'top:0', to: 'bottom:0', size: 'height' },
];

function stretchPinnedButtons(root: Root): void {
  const byDecl = atomicClasses(root);
  const having = (pin: string) => byDecl.get(pin) ?? [];
  for (const { from, to, size } of PINNED) {
    const selectors = having('position:absolute').flatMap((absolute) =>
      having(from).flatMap((start) =>
        having(to).map((end) => `button.${absolute}.${start}.${end}`),
      ),
    );
    if (selectors.length > 0) {
      root.append(cssRule({ selectors }).append({ prop: size, value: '100%' }));
    }
  }
}

export function kromaLegacyCss(): Plugin {
  return {
    postcssPlugin: 'kroma-legacy-css',
    Once(root) {
      stretchPinnedButtons(root);
      stripGridDisplay(root);
      shimAspect(root, collectRatioVars(root));
      shimGap(root);
    },
  };
}
