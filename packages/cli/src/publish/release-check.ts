import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Bundle, readBundle } from '../bundle/read';
import { tagFor } from '../commands/release-decision';
import type { GitHub, Release, ReleaseAsset } from './github';

/** One bundle held up against the release of its version. `bundle` is the
 *  published copy when that one holds the same content in other bytes, and
 *  `upload` says the bundle is not on the release yet. */
export interface Checked {
  tag: string;
  bundle: Bundle;
  release: Release | null;
  upload: boolean;
  conflict?: string;
}

async function publishedBundle(gh: GitHub, asset: ReleaseAsset): Promise<Bundle | null> {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-publish-'));
  try {
    const path = join(dir, asset.name);
    writeFileSync(path, await gh.download(asset));
    return readBundle(path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Whether `bundle` still has to be released, and whether its version is
 *  already released with other content, which is refused. */
export async function checkRelease(gh: GitHub, bundle: Bundle): Promise<Checked> {
  const tag = tagFor(bundle.manifest.id, bundle.manifest.version);
  const release = await gh.release(tag);
  const asset = release?.assets.find((a) => a.name === bundle.file);
  if (!asset) {
    return { tag, bundle, release, upload: true };
  }
  if (asset.digest === `sha256:${bundle.sha256}`) {
    return { tag, bundle, release, upload: false };
  }
  const published = await publishedBundle(gh, asset);
  if (published?.contentHash === bundle.contentHash) {
    return { tag, bundle: published, release, upload: false };
  }
  const conflict = `${tag} is already released with other content. Bump version in module.json past ${bundle.manifest.version}.`;
  return { tag, bundle, release, upload: false, conflict };
}
