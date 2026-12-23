import { execFileSync } from 'node:child_process';
import { dirname } from 'node:path';
import { z } from 'zod';
import { licenseTexts, type Notice } from './notices.ts';

const Metadata = z.object({
  packages: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      version: z.string(),
      license: z.string().nullable(),
      repository: z.string().nullable(),
      manifest_path: z.string(),
      source: z.string().nullable(),
    }),
  ),
  resolve: z.object({
    root: z.string().nullable(),
    nodes: z.array(
      z.object({
        id: z.string(),
        deps: z.array(
          z.object({
            pkg: z.string(),
            dep_kinds: z.array(z.object({ kind: z.string().nullable() })),
          }),
        ),
      }),
    ),
  }),
});

/** `cargo metadata --format-version 1`, the fields the notices read. */
export type Metadata = z.infer<typeof Metadata>;
type Package = Metadata['packages'][number];

type Node = Metadata['resolve']['nodes'][number];

function linkedBy({ deps }: Node): string[] {
  return deps
    .filter((dep) => dep.dep_kinds.some(({ kind }) => kind === null))
    .map(({ pkg }) => pkg);
}

function reached({ packages, resolve }: Metadata): Package[] {
  const links = new Map(resolve.nodes.map((node) => [node.id, linkedBy(node)]));
  const seen = new Set<string>(resolve.root ? [resolve.root] : []);
  for (const id of seen) {
    for (const linked of links.get(id) ?? []) {
      seen.add(linked);
    }
  }
  return packages.filter((pkg) => seen.has(pkg.id) && pkg.source !== null);
}

/**
 * The crates a program links: those its root reaches through normal
 * dependencies, never only a build or dev one, less the workspace's own.
 * Takes one graph per target, and lists a crate several of them link once.
 */
export function linkedCrates(graphs: readonly Metadata[]): Package[] {
  return [...new Map(graphs.flatMap(reached).map((pkg) => [pkg.id, pkg])).values()];
}

function cargoMetadata(manifestPath: string, target: string | undefined): Metadata {
  const json = execFileSync(
    'cargo',
    [
      'metadata',
      '--format-version',
      '1',
      '--locked',
      '--manifest-path',
      manifestPath,
      ...(target ? ['--filter-platform', target] : []),
    ],
    { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  return Metadata.parse(JSON.parse(json));
}

/**
 * The notices of the crates `manifestPath` links when built for `targets`
 * (every target when empty), read with `cargo metadata`.
 */
export function cargoNotices(manifestPath: string, targets: readonly string[] = []): Notice[] {
  const graphs = (targets.length > 0 ? targets : [undefined]).map((target) =>
    cargoMetadata(manifestPath, target),
  );
  return linkedCrates(graphs).map((pkg) => ({
    name: pkg.name,
    version: pkg.version,
    license: pkg.license,
    source: pkg.repository,
    texts: licenseTexts(dirname(pkg.manifest_path)),
  }));
}
