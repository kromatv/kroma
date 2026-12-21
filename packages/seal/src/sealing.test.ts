import { describe, expect, it } from 'vitest';
import vectors from '../vectors.json';
import { fromB64url } from './base64url';
import { createSealing, keptKey } from './sealing';

const HOME = { server: 'https://home.example', endpoint: 'v1.GRANT' };

function phone(text: string | null = null) {
  const vault = { text };
  const sealing = createSealing({
    channel: 'push',
    seed: () => fromB64url(vectors.seed),
    read: async () => vault.text,
    write: async (next) => {
      vault.text = next;
    },
  });
  return { vault, sealing };
}

async function agree(sealing: ReturnType<typeof createSealing>, registration = HOME) {
  const half = await sealing.offer();
  await half.accept(vectors.ciphertext, registration);
}

describe('keeping the keys of sealed registrations', () => {
  it("offers this device's public key and keeps the one the answer leads to", async () => {
    const { vault, sealing } = phone();

    const half = await sealing.offer();
    await half.accept(vectors.ciphertext, HOME);

    expect(half.sealOffer).toBe(vectors.publicKey);
    expect(keptKey(vault.text, vectors.key.id)).toMatchObject(vectors.key);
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
    expect(keptKey(vault.text, 'id6')).toBeDefined();
    expect(keptKey(vault.text, 'id7')).toBeUndefined();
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

  it('knows no key it never kept', () => {
    expect(keptKey(null, vectors.key.id)).toBeUndefined();
  });
});
