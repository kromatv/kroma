import type { Theme } from '#ui/core/theme-create';
import { collectSteps, restated, rulesOf, type StepsOf } from '#ui/core/theme-restated';

type Steps = Map<string, readonly string[]>;

function block(selector: string, theme: Theme, stepsOf: StepsOf): string {
  const body = restated(theme, stepsOf)
    .map(([name, value]) => `${name}:${value}`)
    .join(';');
  return body && `${selector}{${body}}`;
}

export interface Grounds {
  dark: Theme;
  light: Theme;
}

/**
 * What a theme restates on each ground, as the rules of one styling root; empty
 * when it restates nothing.
 *
 * The first three selectors are the token sheet's own (see vite/tokens.ts): the
 * document no ground is stamped on is painted by a rule carrying a `:not()`,
 * and a plainer one here would lose to it however late it arrives. The last two
 * follow a <Ground> of this root, which the token sheet repaints in the stock
 * palette.
 */
export function themeRules(scopeId: string, { dark, light }: Grounds, stepsOf: StepsOf): string {
  const root = `[data-kroma-theme="${scopeId}"]`;
  const ground = `[data-kroma-ground="${scopeId}"]`;
  const system = block(`${root}:not([data-theme])`, light, stepsOf);
  return [
    block(root, dark, stepsOf),
    block(`${root}[data-theme="light"]`, light, stepsOf),
    system && `@media(prefers-color-scheme:light){${system}}`,
    block(`${ground}[data-theme="dark"]`, dark, stepsOf),
    block(`${ground}[data-theme="light"]`, light, stepsOf),
  ].join('');
}

// The alpha steps the build emitted for each colour, read off the token sheet: a
// theme that restates `text` has to restate `text/75` with it. Kept once found
// and never kept empty, since the token sheet may still be on its way in. Every
// rule of the page is read for it, so only once a colour is restated.
function stepReader(): (doc: Document) => Steps {
  let known: Steps | undefined;
  return (doc) => {
    if (known) {
      return known;
    }
    const found = new Map<string, string[]>();
    for (const sheet of doc.styleSheets) {
      for (const rule of rulesOf(sheet)) {
        collectSteps(rule.cssText, found);
      }
    }
    known = found.size > 0 ? found : undefined;
    return found;
  };
}

function write(doc: Document, id: string, css: string): void {
  const found = doc.getElementById(id);
  if (!css) {
    found?.remove();
    return;
  }
  const sheet = found ?? doc.head.appendChild(Object.assign(doc.createElement('style'), { id }));
  sheet.textContent = css;
}

/**
 * The stylesheet a styling root restates its theme in. A sheet rather than
 * inline properties on the root, which outrank every selector and would pin the
 * tokens to one ground. Until a host is attached, publishing writes nothing.
 */
export function createThemeSheet() {
  const stepsIn = stepReader();
  let host: HTMLElement | null = null;
  let scopeId = '';

  const sheetId = () => `kroma-theme-${scopeId}`;

  function publish(dark: Theme, light: Theme = dark): void {
    const doc = host?.ownerDocument;
    if (doc && scopeId) {
      write(
        doc,
        sheetId(),
        themeRules(scopeId, { dark, light }, (name) => stepsIn(doc).get(name) ?? []),
      );
    }
  }

  function attach(root: HTMLElement, id: string): () => void {
    host = root;
    scopeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
    root.dataset.kromaTheme = scopeId;
    return () => {
      root.ownerDocument.getElementById(sheetId())?.remove();
      delete root.dataset.kromaTheme;
      host = null;
    };
  }

  return { publish, attach };
}
