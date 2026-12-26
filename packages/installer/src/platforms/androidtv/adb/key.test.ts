import {
  constants,
  createPublicKey,
  generateKeyPairSync,
  type KeyObject,
  publicDecrypt,
} from 'node:crypto';
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  adbKeys,
  ANDROID_ADB_KEY,
  androidPublicKey,
  existingAdbKeys,
  KROMA_ADB_KEY,
  kromaKey,
  signToken,
} from './key';

vi.mock('node:os', () => import('../../../shared/home.fixture'));

const rsa = (bits = 2048): KeyObject =>
  generateKeyPairSync('rsa', { modulusLength: bits, publicExponent: 65537 }).privateKey;
const key = rsa();

function fromLittleEndian(bytes: Buffer): bigint {
  return BigInt(`0x${Buffer.from(bytes).reverse().toString('hex')}`);
}

beforeEach(() => {
  rmSync(KROMA_ADB_KEY, { force: true });
  rmSync(ANDROID_ADB_KEY, { force: true });
  mkdirSync(dirname(ANDROID_ADB_KEY), { recursive: true });
});

describe('androidPublicKey', () => {
  it('lays out the modulus, its Montgomery values and the exponent as Android reads them', () => {
    const struct = Buffer.from(androidPublicKey(key, 'kroma@test').split(' ')[0] ?? '', 'base64');
    const jwk = key.export({ format: 'jwk' });
    const modulus = BigInt(`0x${Buffer.from(jwk.n ?? '', 'base64url').toString('hex')}`);

    expect(struct).toHaveLength(524);
    expect(struct.readUInt32LE(0)).toBe(64);
    expect(fromLittleEndian(struct.subarray(8, 264))).toBe(modulus);
    expect((BigInt(struct.readUInt32LE(4)) * modulus + 1n) % 2n ** 32n).toBe(0n);
    expect(fromLittleEndian(struct.subarray(264, 520))).toBe(2n ** 4096n % modulus);
    expect(struct.readUInt32LE(520)).toBe(65537);
  });

  it('names the key after whoever made it', () => {
    expect(androidPublicKey(key, 'kroma@salon').endsWith(' kroma@salon')).toBe(true);
  });

  it('refuses a key that is not 2048 bits', () => {
    expect(() => androidPublicKey(rsa(1024))).toThrow('not a 2048-bit RSA key');
  });

  it('refuses a key that is not RSA', () => {
    const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;

    expect(() => androidPublicKey(ec)).toThrow('not an RSA key');
  });
});

describe('signToken', () => {
  it('signs the token as if it were a SHA-1 digest', () => {
    const token = Buffer.alloc(20, 7);

    const signature = signToken(key, token);
    const plain = publicDecrypt(
      { key: createPublicKey(key), padding: constants.RSA_PKCS1_PADDING },
      signature,
    );

    expect(plain.toString('hex')).toBe(`3021300906052b0e03021a05000414${token.toString('hex')}`);
  });

  it('refuses to sign a token that is not the twenty bytes a TV sends', () => {
    expect(() => signToken(key, Buffer.alloc(21, 7))).toThrow('not 20 bytes');
  });
});

describe('kromaKey', () => {
  it('makes a key the first time, readable by its owner alone', async () => {
    await kromaKey();

    expect(statSync(KROMA_ADB_KEY).mode & 0o777).toBe(0o600);
  });

  it('gives the same key every time after that', async () => {
    const first = await kromaKey();
    const second = await kromaKey();

    expect(second.publicKey).toBe(first.publicKey);
  });
});

describe('adbKeys', () => {
  it('offers the key of Google adb first when this computer has one', async () => {
    writeFileSync(ANDROID_ADB_KEY, key.export({ format: 'pem', type: 'pkcs1' }));

    const keys = await adbKeys();

    expect(keys).toHaveLength(2);
    expect(keys[0]?.publicKey.split(' ')[0]).toBe(androidPublicKey(key).split(' ')[0]);
  });

  it('offers only its own key when there is no other', async () => {
    expect(await adbKeys()).toHaveLength(1);
  });

  it('ignores a key file far larger than a key', async () => {
    writeFileSync(ANDROID_ADB_KEY, 'x'.repeat(20_000));

    expect(await adbKeys()).toHaveLength(1);
  });
});

describe('existingAdbKeys', () => {
  it('makes no key when this computer has none', async () => {
    expect(await existingAdbKeys()).toEqual([]);
    expect(existsSync(KROMA_ADB_KEY)).toBe(false);
  });

  it('offers the keys already there', async () => {
    await kromaKey();

    expect(await existingAdbKeys()).toHaveLength(1);
  });
});
