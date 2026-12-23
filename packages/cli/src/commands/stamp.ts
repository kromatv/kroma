import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Entry } from '../bundle/catalog';
import { readBundles, toEntries } from '../bundle/read';
import { findProjects, type Project } from '../project';
import { commitsSince } from '../stamp/commits';
import { withVersion } from '../stamp/manifest-version';
import { nextVersion, startingVersion } from '../stamp/next-version';
import { buildCommand } from './build';
import { DEFAULT_CATALOG, loadPublished } from './published';
import { resolveDir } from './registry';
import { tagFor, verdictFor } from './release-decision';

export interface StampOptions {
  dirs: readonly string[];
  published?: string;
  out?: string;
  cwd?: string;
  build?: (dirs: readonly string[]) => Promise<number>;
}

/** One module the release gives a new version: from the published one to the
 *  next, and how many commits of its own since its tag (`null`: no tag here). */
export interface Stamp {
  id: string;
  dir: string;
  from: string;
  to: string;
  commits: number | null;
}

class Manifests {
  private readonly written = new Map<string, string>();

  write(dir: string, version: string): void {
    const path = join(dir, 'module.json');
    const text = readFileSync(path, 'utf8');
    if (!this.written.has(path)) {
      this.written.set(path, text);
    }
    writeFileSync(path, withVersion(text, version));
  }

  restore(): void {
    for (const [path, text] of this.written) {
      writeFileSync(path, text);
    }
  }
}

interface Moved {
  entry: Entry;
  project: Project;
}

function moved(projects: readonly Project[], live: ReadonlyMap<string, Entry>, out: string) {
  const byId = new Map(projects.map((p) => [p.manifest.id, p]));
  const bundles = readBundles(out).filter((b) => byId.has(b.manifest.id));
  return toEntries(bundles, () => '').flatMap((entry): Moved[] => {
    const project = byId.get(entry.id);
    const stale = verdictFor(entry, live.get(entry.id)).kind === 'stale';
    return project && stale ? [{ entry, project }] : [];
  });
}

async function stampOf({ entry, project }: Moved, cwd: string): Promise<Stamp> {
  const commits = await commitsSince(tagFor(entry.id, entry.version), project.dir, cwd);
  return {
    id: entry.id,
    dir: project.dir,
    from: entry.version,
    to: nextVersion(entry.version, commits ?? []),
    commits: commits?.length ?? null,
  };
}

function report(stamps: readonly Stamp[], total: number): void {
  for (const s of stamps) {
    const since = tagFor(s.id, s.from);
    const why =
      s.commits === null ? `no ${since} tag here` : `${s.commits} commit(s) since ${since}`;
    console.log(`  ${s.id}  ${s.from} -> ${s.to}  (${why})`);
  }
  console.log(`\n${stamps.length} of ${total} module(s) moved and take a new version`);
}

async function liveEntries(source: string | undefined): Promise<Map<string, Entry>> {
  const catalog = await loadPublished(source ?? DEFAULT_CATALOG);
  return new Map((catalog.modules ?? []).map((m) => [m.id, m]));
}

/**
 * `kroma stamp`: build every module at the version its release takes. Each
 * starts from the published version, or a later one its `module.json` names;
 * a bundle whose bytes then differ from the published one gets the next
 * version from the commits since its tag and is built again. The manifests
 * are put back as they were: only the bundles carry the stamped versions.
 */
export async function stampCommand(options: StampOptions): Promise<Stamp[]> {
  const cwd = options.cwd ?? process.cwd();
  const projects = findProjects(options.dirs, cwd);
  const out = resolveDir(options.out, 'dist/modules', cwd);
  const build = options.build ?? ((dirs) => buildCommand({ dirs, out, cwd }));
  const live = await liveEntries(options.published);
  const manifests = new Manifests();
  try {
    for (const p of projects) {
      manifests.write(p.dir, startingVersion(p.manifest.version, live.get(p.manifest.id)?.version));
    }
    await build(projects.map((p) => p.dir));
    const stamps = await Promise.all(moved(projects, live, out).map((m) => stampOf(m, cwd)));
    for (const s of stamps) {
      manifests.write(s.dir, s.to);
    }
    if (stamps.length > 0) {
      await build(stamps.map((s) => s.dir));
    }
    report(stamps, projects.length);
    return stamps;
  } finally {
    manifests.restore();
  }
}
