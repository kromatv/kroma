import { afterAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { TempRoot } from '../temp-root.fixture';
import type { Play } from './play-client';
import { signedWith, unnamedKeys } from './signing-key';

const repo = new TempRoot();

afterAll(() => {
  repo.empty();
});

function playThatAnswers(answers: Record<string, unknown>): Pick<Play, 'get'> {
  return { get: async <T>(path: string, schema: z.ZodType<T>) => schema.parse(answers[path]) };
}

const refused = async () => {
  throw new Error('this asks, it changes nothing');
};

const readOnly = (answers: Record<string, unknown>): Play => ({
  ...playThatAnswers(answers),
  post: refused,
  put: refused,
  upload: refused,
});

describe('signedWith', () => {
  it('names each key of the newest release once, the way an asset links file spells it', async () => {
    const play = readOnly({
      'tracks/tv%3Ainternal/releases': {
        releases: [
          { activeArtifacts: [{ versionCode: 40 }] },
          {},
          { activeArtifacts: [{ versionCode: 42 }, { versionCode: 41 }] },
        ],
      },
      'generatedApks/42': {
        generatedApks: [
          { certificateSha256Hash: 'ab01ff' },
          { certificateSha256Hash: 'AB:01:FF' },
          { certificateSha256Hash: '0c0d0e' },
        ],
      },
    });

    expect(await signedWith(play, 'tv:internal')).toEqual(['AB:01:FF', '0C:0D:0E']);
  });

  it('fails rather than pass for signed on a track with no release', async () => {
    const play = readOnly({ 'tracks/internal/releases': {} });

    await expect(signedWith(play, 'internal')).rejects.toThrow(
      'Google Play has no release on internal, so it signed nothing there.',
    );
  });
});

describe('unnamedKeys', () => {
  it('keeps the keys no app of the file is signed with', () => {
    repo.write({
      'assetlinks.json': JSON.stringify([
        { target: { sha256_cert_fingerprints: ['AA:01'] } },
        { target: { sha256_cert_fingerprints: ['BB:02', 'CC:03'] } },
      ]),
    });

    expect(unnamedKeys(repo.at('assetlinks.json'), ['CC:03', 'DD:04', 'AA:01'])).toEqual(['DD:04']);
  });
});
