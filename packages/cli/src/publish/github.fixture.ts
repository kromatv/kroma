import { createHash } from 'node:crypto';
import type { Change, GitHub, Pages, Release, ReleaseAsset, Upload } from './github';

interface Stored {
  release: Release;
  files: Map<string, Uint8Array>;
}

/** An in-memory repository: its releases, its branches and its Pages site. */
export interface FakeGitHub extends GitHub {
  releases: Map<string, Stored>;
  branches: Map<string, Map<string, string>>;
  site: Pages | null;
  commits: Change[];
}

function attach(stored: Stored, file: Upload): void {
  stored.files.set(file.name, file.bytes);
  stored.release.assets.push({
    id: stored.release.assets.length + 1,
    name: file.name,
    url: `${stored.release.html_url}/${file.name}`,
    digest: `sha256:${createHash('sha256').update(file.bytes).digest('hex')}`,
  });
}

/** A release cut on the fake, holding `files`. */
export function seedRelease(gh: FakeGitHub, tag: string, files: readonly Upload[]): Release {
  const release = { id: gh.releases.size + 1, html_url: `https://fake/${tag}`, assets: [] };
  const stored: Stored = { release, files: new Map() };
  gh.releases.set(tag, stored);
  files.forEach((file) => attach(stored, file));
  return release;
}

function storedWhere(gh: FakeGitHub, found: (s: Stored) => boolean): Stored {
  const stored = [...gh.releases.values()].find(found);
  if (!stored) {
    throw new Error('no such release');
  }
  return stored;
}

function download(gh: FakeGitHub, asset: ReleaseAsset): Uint8Array {
  const stored = storedWhere(gh, (s) => s.release.assets.includes(asset));
  return stored.files.get(asset.name) ?? new Uint8Array();
}

function commit(gh: FakeGitHub, change: Change): string {
  gh.commits.push(change);
  const files = gh.branches.get(change.branch) ?? new Map<string, string>();
  change.files.forEach((content, path) => files.set(path, content));
  gh.branches.set(change.branch, files);
  return `sha${gh.commits.length}`;
}

function enablePages(gh: FakeGitHub, branch: string): Pages {
  gh.site = {
    html_url: 'https://acme.github.io/kroma-notes/',
    build_type: 'legacy',
    source: { branch, path: '/' },
  };
  return gh.site;
}

/** A {@link GitHub} on `repo` that keeps everything it is told in memory. */
export function fakeGitHub(repo = 'acme/kroma-notes'): FakeGitHub {
  const gh: FakeGitHub = {
    repo,
    releases: new Map(),
    branches: new Map(),
    site: null,
    commits: [],
    release: async (tag) => gh.releases.get(tag)?.release ?? null,
    createRelease: async (tag) => seedRelease(gh, tag, []),
    upload: async (release, file) =>
      attach(
        storedWhere(gh, (s) => s.release === release),
        file,
      ),
    download: async (asset) => download(gh, asset),
    readFile: async (branch, path) => gh.branches.get(branch)?.get(path) ?? null,
    commit: async (change) => commit(gh, change),
    pages: async () => gh.site,
    enablePages: async (branch) => enablePages(gh, branch),
  };
  return gh;
}
