import { describe, expect, it } from 'vitest';
import vectors from '../vectors.json';
import { openSealed, sealedKeyId } from './envelope';
import { sealJson } from './seal-json.fixture';

const KEY = vectors.key;
const JSON_TEXT = JSON.stringify({ title: 'Dune', body: 'Ready to watch' });

const changed = (sealed: string, at: number) => {
  const other = sealed.at(at) === 'A' ? 'B' : 'A';
  return `${sealed.slice(0, at)}${other}${sealed.slice(at + 1)}`;
};

describe('opening a sealed text', () => {
  it('reads what the server sealed', async () => {
    const opened = await openSealed(KEY, vectors.sealed);

    expect(opened?.trimEnd()).toBe(vectors.json);
  });

  it('reads the same JSON through the padding', async () => {
    const sealed = await sealJson(KEY, JSON_TEXT);

    const opened = await openSealed(KEY, sealed);

    expect(JSON.parse(opened ?? '')).toEqual({ title: 'Dune', body: 'Ready to watch' });
  });

  it('answers null for a key of another id', async () => {
    expect(await openSealed({ ...KEY, id: 'AAAAAAAAAAA' }, vectors.sealed)).toBeNull();
  });

  it('answers null for another key under the same id', async () => {
    const other = { id: KEY.id, key: vectors.sharedSecret };

    expect(await openSealed(other, vectors.sealed)).toBeNull();
  });

  it.each([
    ['the version', 1],
    ['the key id', 4],
    ['the nonce', 16],
    ['the text', -30],
  ])('answers null once %s changed on the way', async (_part, at) => {
    const sealed = changed(vectors.sealed, vectors.sealed.length * Number(at < 0) + at);
    const key = { ...KEY, id: sealedKeyId(sealed) ?? KEY.id };

    expect(await openSealed(key, sealed)).toBeNull();
  });

  it('answers null for text that is not base64url', async () => {
    expect(await openSealed(KEY, `v1.${KEY.id}.not*base64`)).toBeNull();
  });
});

describe('naming the key of a sealed text', () => {
  it('reads the id in the open', () => {
    expect(sealedKeyId(vectors.sealed)).toBe(KEY.id);
  });

  it.each(['', 'v1', 'v1.id', 'v1..blob', 'v1.id.', 'v2.id.blob', 'v1.id.blob.more'])(
    'answers null for %j',
    (text) => {
      expect(sealedKeyId(text)).toBeNull();
    },
  );
});
