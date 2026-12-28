// What a module the dev server serves imports, so that a style saved in an
// editor is painted where it is worn, with the page left as it is.

import { restyle } from '#ui/core/theme';

interface Held {
  readonly shown: object;
  readonly become: (next: object) => void;
}

/** The part of Vite's `import.meta.hot` a module hands over. */
interface Hot {
  readonly data: { styles?: Map<string, Held> };
}

type Exports = Readonly<Record<string, unknown>>;

const NOTHING = () => undefined;

const callable = (made: object) => (typeof made === 'function' ? made : NOTHING);

/** `first`, read through an object that can become another definition under the
 *  components that hold it. */
function holding(first: object): Held {
  let current = first;
  let called = callable(first);
  const shown = new Proxy(typeof first === 'function' ? NOTHING : {}, {
    apply: (_, self, args) => Reflect.apply(called, self, args),
    get: (_, key) => Reflect.get(current, key),
    has: (_, key) => Reflect.has(current, key),
    ownKeys: () => Reflect.ownKeys(current),
    getOwnPropertyDescriptor: (_, key) => ({
      ...Reflect.getOwnPropertyDescriptor(current, key),
      configurable: true,
    }),
  });
  const become = (next: object) => {
    current = next;
    called = callable(next);
  };
  return { shown, become };
}

/** The set of styles or the recipe a module exports as `name`. Run again after
 *  a save, it gives back the one the page holds, now painting what `made` says. */
export function keepStyle<T extends object>(hot: Hot | undefined, name: string, made: T): T;
export function keepStyle(hot: Hot | undefined, name: string, made: object): object {
  if (!hot) {
    return made;
  }
  hot.data.styles ??= new Map();
  const held = hot.data.styles.get(name);
  if (held && typeof held.shown === typeof made) {
    held.become(made);
    requestAnimationFrame(restyle);
    return held.shown;
  }
  const first = holding(made);
  hot.data.styles.set(name, first);
  return first.shown;
}

/** The module served at `url`, as the page holds it. */
export const moduleAt = (url: string): Promise<Exports> => import(/* @vite-ignore */ url);

/** What else than its styles changed in a module that was run again: the reason
 *  its importers have to run too, or null. */
export function changedBeside(before: Exports, after: Exports | undefined): string | null {
  if (!after) {
    return 'the module did not load';
  }
  const names = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changed = [...names].find((name) => before[name] !== after[name]);
  return changed === undefined ? null : `"${changed}" is not a style and changed`;
}
