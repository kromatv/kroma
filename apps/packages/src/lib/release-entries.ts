import { SPK_ARCHES, type SpkArch, spkArch } from '#site/lib/arch';
import type { Entry } from '#site/lib/catalog-entry';

export type GhAsset = {
  name: string;
  size: number;
  browser_download_url: string;
  updated_at?: string | null;
};

export type GhRelease = {
  tag_name: string;
  name: string | null;
  draft: boolean;
  prerelease: boolean;
  published_at: string | null;
  html_url: string;
  body?: string | null;
  assets: GhAsset[];
};

function channelOf(r: GhRelease): Entry['channel'] | null {
  if (r.draft) {
    return null;
  }
  if (r.tag_name === 'canary') {
    return 'canary';
  }
  return r.prerelease ? null : 'stable';
}

const uploadedAt = (asset: GhAsset) => asset.updated_at ?? '';

const newestSpk = (assets: GhAsset[], arch: SpkArch): GhAsset | undefined =>
  assets
    .filter((a) => a.name.endsWith('.spk') && spkArch(a.name) === arch)
    .sort((a, b) => uploadedAt(b).localeCompare(uploadedAt(a)))[0];

const newestSpks = (assets: GhAsset[]): GhAsset[] =>
  SPK_ARCHES.flatMap((arch) => newestSpk(assets, arch) ?? []);

/** The packages a release offers, one per arch it was built for. A draft and a
 *  prerelease that is not the rolling canary offer none. */
export function releaseEntries(r: GhRelease): Entry[] {
  const channel = channelOf(r);
  if (!channel) {
    return [];
  }
  return newestSpks(r.assets).map((spk) => ({
    channel,
    arch: spkArch(spk.name),
    tag: r.tag_name,
    releaseName: r.name || r.tag_name,
    releaseUrl: r.html_url,
    // The rolling `canary` tag keeps the date it was first cut; its asset does not.
    publishedAt: (channel === 'canary' ? spk.updated_at : null) || r.published_at || '',
    spkName: spk.name,
    spkUrl: spk.browser_download_url,
    spkSize: spk.size,
    notes: (r.body ?? '').trim(),
    info: null,
  }));
}
