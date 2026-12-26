import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { LISTED_CERTIFICATE } from '../samsung/listed.fixture';
import { readPkcs12 } from './pkcs12';
import { writeArchive } from './pkcs12.fixture';

vi.mock('node:child_process', async (original) => {
  const { spawnSync: spawn } = await original<typeof import('node:child_process')>();
  return { spawnSync: vi.fn(spawn) };
});

const directory = mkdtempSync(join(tmpdir(), 'kroma-pkcs12-'));
const issued = writeArchive(directory, 'leaf');
const LEAF = readFileSync(join(directory, 'leaf.crt'), 'utf8');
const KEY = readFileSync(join(directory, 'leaf.key'), 'utf8');

const unpacking = (stdout: string, error?: Error) =>
  vi.mocked(spawnSync).mockReturnValueOnce({
    pid: 1,
    output: [],
    stdout,
    stderr: '',
    status: 0,
    signal: null,
    error,
  });

describe('readPkcs12', () => {
  it('returns the chain leaf first, then the authority that issued it', () => {
    const { chain } = readPkcs12(issued);

    expect(chain.map((certificate) => certificate.subject)).toEqual([
      expect.stringContaining('CN=leaf'),
      expect.stringContaining('CN=leaf authority'),
    ]);
  });

  it('returns the key the leaf certificate belongs to', () => {
    const { chain, key } = readPkcs12(issued);

    expect(chain[0]?.checkPrivateKey(key)).toBe(true);
  });

  it('names the archive the password did not open', () => {
    expect(() => readPkcs12({ ...issued, password: 'wrong' })).toThrow(issued.archive);
  });

  it('leaves out a certificate that issued none of the others', () => {
    unpacking(`${KEY}${LISTED_CERTIFICATE}${LEAF}`);

    expect(readPkcs12(issued).chain).toHaveLength(1);
  });

  it.each([
    ['no private key', LEAF, 'holds no private key'],
    ['no certificate for its key', KEY + LISTED_CERTIFICATE, 'belongs to its private key'],
  ])('refuses an archive with %s', (_, pem, refusal) => {
    unpacking(pem);

    expect(() => readPkcs12(issued)).toThrow(refusal);
  });

  it('says what is missing on a computer with no openssl', () => {
    unpacking('', new Error('ENOENT'));

    expect(() => readPkcs12(issued)).toThrow('openssl is needed to read a .p12 and is not here');
  });
});
