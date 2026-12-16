import { basename } from 'node:path';

/** The two shells whose components must not share a name, as repository paths. */
export const SHELLS = ['clients/web/src/', 'clients/mobile/src/'];

/** The committed list of known twins, each with the reason it stays: `{ file name: reason }`. */
export const LIST = 'packages/lint-rules/debt/shell-twins.json';

const COMPONENT = '.component.tsx';
const SHARED_HOME =
  'Move a screen both shells draw into `@kromatv/app`, a part of the console into `@kromatv/admin`, and import it from both. When the two are different things, give them names that say so.';

function byText(left, right) {
  return left.localeCompare(right);
}

function isShellComponent(path) {
  return path.endsWith(COMPONENT) && SHELLS.some((shell) => path.startsWith(shell));
}

function inBothShells(paths) {
  return SHELLS.every((shell) => paths.some((path) => path.startsWith(shell)));
}

/** Every component file name both shells hold, with the paths that hold it: `{ name: [path] }`. */
export function twinsOf(paths) {
  const holders = new Map();
  for (const path of paths.filter(isShellComponent).sort(byText)) {
    const name = basename(path);
    holders.set(name, [...(holders.get(name) ?? []), path]);
  }
  const names = [...holders.keys()].sort(byText).filter((name) => inBothShells(holders.get(name)));
  return Object.fromEntries(names.map((name) => [name, holders.get(name)]));
}

/**
 * Where the shells and the list disagree: `fresh` is a twin the list does not
 * name, `stale` a listed name that is no longer in both shells.
 */
export function compareTwins(known, twins) {
  return {
    fresh: Object.keys(twins)
      .filter((name) => !Object.hasOwn(known, name))
      .map((name) => ({ name, paths: twins[name] })),
    stale: Object.keys(known).filter((name) => !Object.hasOwn(twins, name)),
  };
}

/** The lines a developer reads when the check fails, the new twins first. */
export function report({ fresh, stale }) {
  const lines = [];
  if (fresh.length > 0) {
    lines.push(`A component with the same name in ${SHELLS.join(' and ')}:`);
    for (const { name, paths } of fresh) {
      lines.push(`  ${name}`, ...paths.map((path) => `    ${path}`));
    }
    lines.push(SHARED_HOME, '');
  }
  if (stale.length > 0) {
    lines.push(
      `Listed but no longer in both shells. Remove from ${LIST}:`,
      ...stale.map((name) => `  ${name}`),
      '',
    );
  }
  return lines.join('\n');
}
