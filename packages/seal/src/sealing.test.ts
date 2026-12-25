import { describe, expect, it, vi } from 'vitest';
import vectors from '../vectors.json';
import { fromB64url } from './base64url';
import { keptKeys, openKept } from './kept-keys';
import { createSealing } from './sealing';

const HOME = { server: 'https://home.example', endpoint: 'v1.GRANT' };

function phone(text: string | null = null) {
  const vault = {
    text,
    write: vi.fn(async (next: string) => {
      vault.text = next;
    }),
  };
  const sealing = createSealing({
    channel: 'push',
    read: async () => vault.text,
    write: vault.write,
  });
  return { vault, sealing };
}

const drawSeed = () =>
  vi.spyOn(crypto, 'getRandomValues').mockReturnValueOnce(fromB64url(vectors.seed));

async function agree(sealing: ReturnType<typeof createSealing>, registration = HOME) {
  drawSeed();
  const half = await sealing.offer();
  await half.accept(vectors.ciphertext, registration);
}

describe('keeping the keys of sealed registrations', () => {
  it("offers this device's public key and keeps the one the answer leads to", async () => {
    const { vault, sealing } = phone();
    drawSeed();

    const half = await sealing.offer();
    await half.accept(vectors.ciphertext, HOME);

    expect(half.sealOffer).toBe(vectors.publicKey);
    expect(await openKept(vault.text, vectors.sealed)).toContain(vectors.json);
  });

  it('covers the registration it agreed on, on that server only', async () => {
    const { sealing } = phone();
    const before = await sealing.covers(HOME);

    await agree(sealing);

    expect(before).toBe(false);
    expect(await sealing.covers(HOME)).toBe(true);
    expect(await sealing.covers({ ...HOME, server: 'https://other.example' })).toBe(false);
    expect(await sealing.covers({ ...HOME, endpoint: 'v1.NEXT' })).toBe(false);
  });

  it('keeps the eight newest keys, so a push already on its way still opens', async () => {
    const older = Array.from({ length: 8 }, (_, n) => ({
      id: `id${n}`,
      key: 'k',
      server: HOME.server,
      endpoint: `v1.${n}`,
    }));
    const { vault, sealing } = phone(JSON.stringify(older));

    await agree(sealing);

    expect(await sealing.covers(HOME)).toBe(true);
    expect(keptKeys(vault.text).map(({ id }) => id)).toEqual(
      [vectors.key.id].concat(['id0', 'id1', 'id2', 'id3', 'id4', 'id5', 'id6']),
    );
  });

  it('keeps both keys when two registrations agree on one at once', async () => {
    const { sealing } = phone();
    const next = { ...HOME, endpoint: 'v1.NEXT' };

    await Promise.all([agree(sealing), agree(sealing, next)]);

    expect(await sealing.covers(HOME)).toBe(true);
    expect(await sealing.covers(next)).toBe(true);
  });

  it('keeps the next key after one the vault refused', async () => {
    const { vault, sealing } = phone();
    vault.write.mockRejectedValueOnce(new Error('locked'));

    await expect(agree(sealing)).rejects.toThrow('locked');
    await agree(sealing);

    expect(await sealing.covers(HOME)).toBe(true);
  });

  it('keeps nothing from an answer that is no ciphertext', async () => {
    const { vault, sealing } = phone();
    const half = await sealing.offer();

    await expect(half.accept('AAAA', HOME)).rejects.toThrow();

    expect(vault.text).toBeNull();
  });

  it.each([null, 'not json', '{"id":"x"}'])('starts over from %j', async (text) => {
    const { vault, sealing } = phone(text);

    await agree(sealing);

    expect(await sealing.covers(HOME)).toBe(true);
    expect(JSON.parse(vault.text ?? '')).toHaveLength(1);
  });

  it('opens nothing sealed with a key it never kept', async () => {
    const { vault, sealing } = phone();
    const before = await openKept(vault.text, vectors.sealed);

    await agree(sealing);

    expect(before).toBeNull();
    expect(await openKept(vault.text, `v1.AAAAAAAAAAA.${'A'.repeat(64)}`)).toBeNull();
  });
});
