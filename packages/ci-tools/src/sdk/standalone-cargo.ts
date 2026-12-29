import { parse as parseToml } from 'smol-toml';
import { z } from 'zod';
import { isVendored } from './crate-closure';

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

function dependencyLine(line: string, ws: Ws): string {
  const [, name, member] = WORKSPACE_LINE.exec(line) ?? [];
  if (!name || !member) {
    return line;
  }
  const spec = ws.dependencies[name];
  if (spec === undefined) {
    throw new Error(`${name} is not in [workspace.dependencies]`);
  }
  if (outsideClosure(name, spec)) {
    throw new Error(`${name} does not ship in the SDK: add it to the closure`);
  }
  return `${name} = ${concreteDep(name, parseInline(member), spec)}`;
}

function rewritten(line: string, table: string, ws: Ws): string {
  if (table === 'package') {
    return packageLine(line, ws);
  }
  return table.endsWith('dependencies') ? dependencyLine(line, ws) : line;
}

const NOT_SHIPPED: ReadonlySet<string> = new Set(['dev-dependencies', 'bench', 'test']);

/**
 * A member crate's `Cargo.toml` rewritten to stand alone: `*.workspace = true`
 * package fields inlined, `{ workspace = true }` dependencies replaced by the
 * concrete spec, and the `[dev-dependencies]`, `[[bench]]` and `[[test]]` tables
 * gone (the vendored crates ship to be linked, not tested). A dependency on a
 * crate that does not ship is refused.
 */
export function standaloneCargoToml(text: string, ws: Ws): string {
  let table = '';
  const kept = text.split('\n').flatMap((line) => {
    table = /^\[{1,2}([^[\]]+)\]{1,2}\s*$/.exec(line)?.[1] ?? table;
    return NOT_SHIPPED.has(table) ? [] : [rewritten(line, table, ws)];
  });
  return `${kept.join('\n').trimEnd()}\n`;
}

function outsideClosure(name: string, spec: Dep): boolean {
  return (
    !isVendored(name) &&
    typeof spec !== 'string' &&
    spec.path !== undefined &&
    spec.version === undefined
  );
}
