import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Catalog, Entry } from '../bundle/catalog';
import { readBundles, toEntries } from '../bundle/read';
import { findProjects, type Project, workingDir } from '../project';
import { commitsSince } from '../stamp/commits';
import { withVersion } from '../stamp/manifest-version';
import { nextVersion, startingVersion } from '../stamp/next-version';
import { ownCatalog } from '../publish/own-catalog';
import { buildCommand } from './build';
import { loadPublished } from './published';
import { repoRoot } from '../scaffold/versions';
import { resolveDir } from './registry';
import { tagFor, verdictFor } from './release-decision';

export interface StampOptions {
  dirs: readonly string[];
  /** The catalog to start from: when left out, the official one for KROMA's own
   *  modules, and for another repository the one it publishes. */
  published?: string;
  out?: string;
  cwd?: string;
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
  const stale = toEntries(readBundles(out), () => '').filter(
    (entry) => verdictFor(entry, live.get(entry.id)).kind === 'stale',
  );
  return projects.flatMap((project): Moved[] =>
    stale.filter(({ id }) => id === project.manifest.id).map((entry) => ({ entry, project })),
  );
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

function liveCatalog({ published }: StampOptions, cwd: string): Promise<Catalog> {
  return published || repoRoot(cwd) ? loadPublished(published) : ownCatalog(cwd);
}

async function liveEntries(options: StampOptions, cwd: string): Promise<Map<string, Entry>> {
  const catalog = await liveCatalog(options, cwd);
  return new Map(catalog.modules.map((m) => [m.id, m]));
}

/**
 * `kroma stamp`: build every module at the version its release takes. Each
 * starts from the published version, or a later one its `module.json` names;
 * a bundle whose bytes then differ from the published one gets the next
 * version from the commits since its tag and is built again. The manifests
 * are put back as they were: only the bundles carry the stamped versions.
 */
export async function stampCommand(options: StampOptions): Promise<Stamp[]> {
  const cwd = workingDir(options);
  const projects = findProjects(options.dirs, cwd);
  const out = resolveDir(options.out, 'dist/modules', cwd);
  const build = (built: readonly { dir: string }[]) =>
    buildCommand({ dirs: built.map(({ dir }) => dir), out, cwd });
  const live = await liveEntries(options, cwd);
  const manifests = new Manifests();
  try {
    for (const p of projects) {
      manifests.write(p.dir, startingVersion(p.manifest.version, live.get(p.manifest.id)?.version));
    }
    await build(projects);
    const stamps = await Promise.all(moved(projects, live, out).map((m) => stampOf(m, cwd)));
    for (const s of stamps) {
      manifests.write(s.dir, s.to);
    }
    if (stamps.length > 0) {
      await build(stamps);
    }
    report(stamps, projects.length);
    return stamps;
  } finally {
    manifests.restore();
  }
}
