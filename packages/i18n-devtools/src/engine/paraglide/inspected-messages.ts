import type { Inspector, Vars } from '../engine';

type Inputs = Record<string, unknown>;

type Rendering = (inputs?: Inputs, options?: { locale?: string }) => string;

/** What a page shares with every message on it: who is watching them, if anyone. */
export interface Inspected {
  inspector: Inspector | null;
}

function watched(inputs: Inputs, read: Set<string>): Inputs {
  return new Proxy(inputs, {
    get(target, name, receiver) {
      if (typeof name === 'string') {
        read.add(name);
      }
      return Reflect.get(target, name, receiver);
    },
  });
}

// An input is whatever the app passed, and `String(x)` on an object reads
// `[object Object]`, which says nothing about what was rendered.
function text(value: unknown): string {
  return typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value);
}

function varsIn(inputs: Inputs): Vars | undefined {
  const vars: Vars = {};
  for (const [name, value] of Object.entries(inputs)) {
    if (value === undefined) {
      continue;
    }
    vars[name] = typeof value === 'number' ? value : text(value);
  }
  return Object.keys(vars).length > 0 ? vars : undefined;
}

const isRendering = (value: unknown): value is Rendering => typeof value === 'function';

interface Watched<M> {
  messages: M;
  held: Inspected;
  getLocale: () => string;
}

function inspectedRendering(
  key: string,
  message: Rendering,
  { held, getLocale }: Watched<object>,
): Rendering {
  return (inputs, options) => {
    const inspect = held.inspector;
    if (!inspect) {
      return message(inputs, options);
    }
    const given = inputs ?? {};
    const read = new Set<string>();
    const rendered = message(watched(given, read), options);
    const locale = options?.locale ?? getLocale();
    return inspect({
      key,
      from: { scope: null, locale },
      locale,
      text: rendered,
      vars: varsIn(given),
      holes: [...read].filter((hole) => given[hole] === undefined),
    });
  };
}

/** The `m` namespace whose every message tells the inspector what it rendered,
 *  the same function each time a message is read. */
export function inspectedMessages<M extends object>(on: Watched<M>): M {
  const wrappers = new Map<string | symbol, Rendering>();
  return new Proxy(on.messages, {
    get(target, name, receiver) {
      const value: unknown = Reflect.get(target, name, receiver);
      if (!isRendering(value)) {
        return value;
      }
      const known = wrappers.get(name);
      if (known) {
        return known;
      }
      const made = inspectedRendering(String(name), value, on);
      wrappers.set(name, made);
      return made;
    },
  });
}
