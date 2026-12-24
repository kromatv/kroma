import { parse as parseToml } from 'smol-toml';
import { z } from 'zod';
import { isVendored } from './crate-closure';
import {
  featureWithout,
  lintsForDroppedFeatures,
  tableOf,
  withoutDroppedFeatures,
} from './dropped-features';

const Dep = z.union([
  z.string(),
  z
    .object({
      version: z.string().optional(),
      path: z.string().optional(),
      features: z.array(z.string()).optional(),
      'default-features': z.boolean().optional(),
      optional: z.boolean().optional(),
      workspace: z.boolean().optional(),
    })
    .loose(),
]);
type Dep = z.infer<typeof Dep>;

export const Workspace = z.object({
  workspace: z.object({
    package: z.object({ edition: z.string(), 'rust-version': z.string(), license: z.string() }),
    dependencies: z.record(z.string(), Dep),
  }),
});

function tomlValue(v: unknown): string {
  if (typeof v === 'string') {
    return JSON.stringify(v);
  }
  if (typeof v === 'boolean' || typeof v === 'number') {
    return String(v);
  }
  if (Array.isArray(v)) {
    return `[${v.map(tomlValue).join(', ')}]`;
  }
  throw new Error(`cannot write ${JSON.stringify(v)} as TOML`);
}

function inline(spec: Record<string, unknown>): string {
  const fields = Object.entries(spec)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k} = ${tomlValue(v)}`);
  return `{ ${fields.join(', ')} }`;
}

const Features = z.array(z.string()).default([]);

/** The concrete spec a `{ workspace = true, ... }` line stands for: the
 *  workspace's version and features, plus what the member added. Closure crates
 *  become sibling path deps. */
export function concreteDep(name: string, member: Record<string, unknown>, workspace: Dep): string {
  const ws = typeof workspace === 'string' ? { version: workspace } : workspace;
  const { workspace: _, ...rest } = member;
  const spec: Record<string, unknown> = { ...ws, ...rest };
  if (isVendored(name)) {
    delete spec.version;
    spec.path = `../${name}`;
  } else {
    delete spec.path;
  }
  const features = [...new Set([...(ws.features ?? []), ...Features.parse(member.features)])];
  if (features.length) {
    spec.features = features;
  } else {
    delete spec.features;
  }
  return inline(spec);
}

const WORKSPACE_LINE = /^([A-Za-z0-9_-]+)\s*=\s*(\{[^}]*\bworkspace\s*=\s*true\b[^}]*\})\s*$/;

const Inline = z.object({ x: z.record(z.string(), z.unknown()) });

const parseInline = (text: string): Record<string, unknown> =>
  Inline.parse(parseToml(`x = ${text}`)).x;

type Ws = z.infer<typeof Workspace>['workspace'];

const PACKAGE_FIELDS = ['edition', 'rust-version', 'license'] as const;

function packageLine(line: string, ws: Ws): string {
  const inherited = /^(\S+)\.workspace\s*=\s*true\s*$/.exec(line)?.[1];
  const field = PACKAGE_FIELDS.find((name) => name === inherited);
  return field ? `${field} = ${JSON.stringify(ws.package[field])}` : line;
}

interface Rewrite {
  ws: Ws;
  table: string;
  out: string[];
  comments: string[];
  dropped: string[];
  droppedFeatures: string[];
}

function dependencyLine(line: string, { ws, dropped }: Rewrite): string | null {
  const [, name, member] = WORKSPACE_LINE.exec(line) ?? [];
  if (!name || !member) {
    return line;
  }
  const spec = ws.dependencies[name];
  if (spec === undefined) {
    throw new Error(`${name} is not in [workspace.dependencies]`);
  }
  if (outsideClosure(name, spec)) {
    dropped.push(name);
    return null;
  }
  return `${name} = ${concreteDep(name, parseInline(member), spec)}`;
}

function featureLine(line: string, { dropped, droppedFeatures }: Rewrite): string | null {
  const kept = featureWithout(line, dropped);
  const feature = kept === null ? /^([A-Za-z0-9_-]+)\s*=/.exec(line)?.[1] : undefined;
  if (feature) {
    droppedFeatures.push(feature);
  }
  return kept;
}

function rewritten(line: string, state: Rewrite): string | null {
  if (state.table === 'package') {
    return packageLine(line, state.ws);
  }
  if (state.table.endsWith('dependencies')) {
    return dependencyLine(line, state);
  }
  return state.table === 'features' ? featureLine(line, state) : line;
}

function takeLine(line: string, state: Rewrite): void {
  if (line.trimStart().startsWith('#')) {
    state.comments.push(line);
    return;
  }
  const kept = rewritten(line, state);
  if (kept !== null) {
    state.out.push(...state.comments, kept);
  }
  state.comments.length = 0;
}

/**
 * A member crate's `Cargo.toml` rewritten to stand alone: `*.workspace = true`
 * package fields inlined, `{ workspace = true }` dependencies replaced by the
 * concrete spec, whatever names a crate outside the closure dropped along with
 * the comment that introduced it, and the `[dev-dependencies]` table gone (the
 * vendored crates ship to be linked, not tested).
 */
export function standaloneCargoToml(text: string, ws: Ws): string {
  const state: Rewrite = {
    ws,
    table: '',
    out: [],
    comments: [],
    dropped: [],
    droppedFeatures: [],
  };
  for (const line of text.split('\n')) {
    state.table = tableOf(line) ?? state.table;
    if (state.table !== 'dev-dependencies') {
      takeLine(line, state);
    }
  }
  const out = withoutDroppedFeatures([...state.out, ...state.comments], state.droppedFeatures);
  while (out.at(-1) === '') {
    out.pop();
  }
  return `${[...out, ...lintsForDroppedFeatures(state.droppedFeatures)].join('\n')}\n`;
}

/** A repository crate that is not vendored: a path-only workspace dependency
 *  outside the closure (the engine behind the SDK's in-repo `engine` feature). */
function outsideClosure(name: string, spec: Dep): boolean {
  return (
    !isVendored(name) &&
    typeof spec !== 'string' &&
    spec.path !== undefined &&
    spec.version === undefined
  );
}
