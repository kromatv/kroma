import type { ModuleRecord, RegistryArtifact, RegistryEntry } from '@kromatv/registry';
import { describe, expect, it } from 'vitest';
import { type CommunityRule, servedEntry, servedRecord } from './community-filter';
import { INTEGRITY, signer } from './signer.fixture';

const ICON = `data:image/svg+xml;base64,${btoa('<svg viewBox="0 0 24 24"/>')}`;
const ACTIVE_ICON = `data:image/svg+xml;base64,${btoa('<svg onload="x()"/>')}`;

const RULE: CommunityRule = { prefix: 'io.lumen', official: new Set() };

const artifact = (extra: Partial<RegistryArtifact> = {}): RegistryArtifact => ({
  url: 'https://dl.test/a.kmod',
  size: 1,
  integrity: INTEGRITY,
  ...extra,
});

const entry = (extra: Partial<RegistryEntry> = {}): RegistryEntry => ({
  id: 'io.lumen.notes',
  name: 'Notes',
  version: '1.0.0',
  artifacts: [artifact()],
  ...extra,
});

const record = (versions: Record<string, RegistryArtifact[]>, latest: string): ModuleRecord => ({
  apiVersion: 1,
  id: 'io.lumen.notes',
  name: 'Notes',
  latest,
  distTags: { latest, beta: '2.0.0-beta.1' },
  versions: Object.fromEntries(
    Object.entries(versions).map(([version, artifacts]) => [version, { artifacts }]),
  ),
});

describe('servedEntry', () => {
  it('serves a module under the prefix as its author published it', async () => {
    const served = await servedEntry(entry({ icon: ICON }), RULE);

    expect(served).toEqual(entry({ icon: ICON }));
  });

  it('drops a module outside the prefix, even one that only shares its letters', async () => {
    const ids = ['io.other.notes', 'io.lumenx.notes'];

    const served = await Promise.all(ids.map((id) => servedEntry(entry({ id }), RULE)));

    expect(served).toEqual([null, null]);
  });

  it('drops a module the official catalog serves', async () => {
    const rule = { ...RULE, official: new Set(['io.lumen.notes']) };

    expect(await servedEntry(entry(), rule)).toBeNull();
  });

  it('drops an artifact not served over https, and the module it leaves empty', async () => {
    const plain = artifact({ url: 'http://dl.test/a.kmod' });

    const [mixed, bare] = await Promise.all([
      servedEntry(entry({ artifacts: [plain, artifact()] }), RULE),
      servedEntry(entry({ artifacts: [plain] }), RULE),
    ]);

    expect(mixed?.artifacts).toEqual([artifact()]);
    expect(bare).toBeNull();
  });

  it('drops an icon that could run or reach outside the page', async () => {
    const served = await servedEntry(entry({ icon: ACTIVE_ICON }), RULE);

    expect(served?.icon).toBeNull();
  });
});

describe('servedEntry with a pinned key', () => {
  it('serves an artifact the key signed, with its signature', async () => {
    const author = signer();
    const signed = artifact({ signature: author.signature('io.lumen.notes', '1.0.0') });

    const served = await servedEntry(entry({ artifacts: [signed] }), {
      ...RULE,
      publicKey: author.key,
    });

    expect(served?.artifacts).toEqual([signed]);
  });

  it('drops an artifact unsigned, signed by another key, or signed for another version', async () => {
    const [author, stranger] = [signer(), signer()];
    const artifacts = [
      artifact(),
      artifact({ signature: stranger.signature('io.lumen.notes', '1.0.0') }),
      artifact({ signature: author.signature('io.lumen.notes', '0.9.0') }),
    ];

    const served = await Promise.all(
      artifacts.map((a) =>
        servedEntry(entry({ artifacts: [a] }), { ...RULE, publicKey: author.key }),
      ),
    );

    expect(served).toEqual([null, null, null]);
  });
});

describe('servedRecord', () => {
  it('serves every version that keeps an artifact', async () => {
    const served = await servedRecord(record({ '1.0.0': [artifact()] }, '1.0.0'), RULE);

    expect(served?.versions).toEqual({ '1.0.0': { artifacts: [artifact()] } });
  });

  it('drops a version left with no artifact, the tags pointing at it, and moves latest back', async () => {
    const plain = artifact({ url: 'http://dl.test/a.kmod' });
    const versions = { '0.9.0': [artifact()], '1.0.0': [artifact()], '1.1.0': [plain] };

    const served = await servedRecord(record(versions, '1.1.0'), RULE);

    expect(Object.keys(served?.versions ?? {})).toEqual(['0.9.0', '1.0.0']);
    expect(served?.latest).toBe('1.0.0');
    expect(served?.distTags).toEqual({});
  });

  it('keeps only the versions the pinned key signed', async () => {
    const author = signer();
    const versions = {
      '0.9.0': [artifact()],
      '1.0.0': [artifact({ signature: author.signature('io.lumen.notes', '1.0.0') })],
    };

    const served = await servedRecord(record(versions, '1.0.0'), {
      ...RULE,
      publicKey: author.key,
    });

    expect(Object.keys(served?.versions ?? {})).toEqual(['1.0.0']);
    expect(served?.distTags).toEqual({ latest: '1.0.0' });
  });

  it('drops a module left with no version, or outside the prefix', async () => {
    const plain = artifact({ url: 'http://dl.test/a.kmod' });

    const served = await Promise.all([
      servedRecord(record({ '1.0.0': [plain] }, '1.0.0'), RULE),
      servedRecord({ ...record({ '1.0.0': [artifact()] }, '1.0.0'), id: 'io.other.x' }, RULE),
    ]);

    expect(served).toEqual([null, null]);
  });
});
