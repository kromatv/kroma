import type { Entry, SpkInfo } from './catalog-entry';

export function entry(over: Partial<Entry> = {}): Entry {
  return {
    channel: 'stable',
    arch: 'x86_64',
    tag: 'v0.1.25',
    releaseName: 'KROMA 0.1.25',
    releaseUrl: 'https://github.com/kromatv/kroma/releases/tag/v0.1.25',
    publishedAt: '2026-07-01T00:00:00Z',
    spkName: 'kroma-0.1.25-3439372-x86_64.spk',
    spkUrl: 'https://example/kroma.spk',
    spkSize: 1048576,
    notes: '',
    info: null,
    ...over,
  };
}

export const info: SpkInfo = {
  package: 'kroma',
  version: '0.1.25-3439372',
  dname: 'KROMA',
  desc: 'desc',
  arch: 'x86_64',
  firmware: '7.0-40000',
  size: 2097152,
  md5: 'abc123',
  beta: false,
};
