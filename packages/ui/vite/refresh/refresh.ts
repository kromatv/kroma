import { fileURLToPath } from 'node:url';
import { MagicString } from 'magic-string';
import type { Node } from '../atomic/ast.ts';
import { type ModuleScope, parseModule, scopeOf } from '../atomic/module-scope.ts';
import { hookOf } from '../bind/declared.ts';
import { fileOf } from '../file-of.ts';

const CLIENT = fileURLToPath(new URL('./client.ts', import.meta.url));

const PREFILTER = /\b(?:styles|sv|svFor)\b/;

const IMPORT = `import { changedBeside as __kromaChanged, keepStyle as __kromaKeep, moduleAt as __kromaAt } from ${JSON.stringify(CLIENT)};`;

const ACCEPT = `
if (import.meta.hot) {
  __kromaAt(import.meta.url).then((before) => {
    import.meta.hot.accept((after) => {
      const reason = __kromaChanged(before, after);
      if (reason) import.meta.hot.invalidate(reason);
    });
  });
}
`;

type Definition = readonly [name: string, init: Node];

/** The sets of styles and the recipes a module exports. */
function exportedStyles(scope: ModuleScope): Definition[] {
  const exported = new Set(
    [...scope.exports.values()].flatMap((given) => ('local' in given ? [given.local] : [])),
  );
  return [...scope.consts].filter(
    ([name, init]) => exported.has(name) && hookOf(init, scope) !== null,
  );
}

/** A module with components in it is React Refresh's to accept: what it asks of
 *  the other exports, that they stay the same objects, a kept style answers. */
const isOnlyStyles = (file: string) => file.endsWith('.ts');

/** `code` with the styles it exports kept across a save, or null when it
 *  exports none. */
export function refreshModule(code: string, file: string) {
  if (!PREFILTER.test(code)) {
    return null;
  }
  const defined = exportedStyles(scopeOf(parseModule(code, file), file));
  if (defined.length === 0) {
    return null;
  }
  const s = new MagicString(code);
  for (const [name, { start, end }] of defined) {
    s.appendLeft(start, `__kromaKeep(import.meta.hot, ${JSON.stringify(name)}, `);
    s.appendRight(end, ')');
  }
  s.prepend(IMPORT);
  if (isOnlyStyles(file)) {
    s.append(ACCEPT);
  }
  return { code: s.toString(), map: s.generateMap({ hires: true, source: file }) };
}

/**
 * Paints a saved style where it is worn, on a dev server. A style another file
 * imports would otherwise run every file up to the page again, which is a
 * reload: here the page keeps the object it has, and the object says something
 * new.
 */
export function kromaStyleRefresh() {
  return {
    name: 'kroma-style-refresh',
    enforce: 'pre' as const,
    apply: 'serve' as const,
    applyToEnvironment: ({ config }: { config: { consumer: string } }) =>
      config.consumer === 'client',
    transform: {
      order: 'pre' as const,
      filter: { id: { include: /\.tsx?(?:$|\?)/, exclude: /node_modules/ } },
      handler: (code: string, id: string) => refreshModule(code, fileOf(id)),
    },
  };
}
