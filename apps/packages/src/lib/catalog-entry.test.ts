import { describe, expect, it } from 'vitest';
import { cmpEntries, entryVersion } from './catalog-entry';
import { entry, info } from './entry.fixture';

describe('entryVersion', () => {
  it('prefers the sidecar info version', () => {
    expect(entryVersion(entry({ info }))).toBe('0.1.25-3439372');
    expect(entryVersion(entry({ info: { ...info, version: '' } }))).toBe('');
  });

  it('derives from the spk name when there is no sidecar', () => {
    expect(entryVersion(entry())).toBe('0.1.25-3439372');
  });
});

describe('cmpEntries', () => {
  const older = entry({ spkName: 'kroma-0.1.24-1-x86_64.spk' });
  const arm = entry({ arch: 'aarch64', publishedAt: '2026-08-01T00:00:00Z' });
  const intel = entry();
  const again = entry({ publishedAt: '2026-07-02T00:00:00Z' });

  it('lists the newest version first, Intel before ARM, then the newest upload', () => {
    expect([older, arm, intel, again].sort(cmpEntries)).toEqual([again, intel, arm, older]);
    expect([again, intel, arm, older].sort(cmpEntries)).toEqual([again, intel, arm, older]);
  });
});
