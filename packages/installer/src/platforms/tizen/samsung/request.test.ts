import { generateKeyPairSync, X509Certificate } from 'node:crypto';
import { readFileSync, rmSync, statSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { selfSignedCertificate, toPem } from '../../../shared/x509';
import { VD_AUTHOR_CA, VD_PUBLIC_CA } from './authorities';
import { issueAuthor, issueDistributor } from './issuer';
import { keptDuids, SAMSUNG_FILES, SAMSUNG_PROFILE } from './profile';
import { type KeyPair, requestCertificates } from './request';

vi.mock('node:os', () => import('../../../shared/home.fixture'));
vi.mock('./issuer', () => ({ issueAuthor: vi.fn(), issueDistributor: vi.fn() }));
vi.mock('./profile', async (original) => ({
  ...(await original<typeof import('./profile')>()),
  keptDuids: vi.fn(() => []),
}));

const samsung = generateKeyPairSync('rsa', { modulusLength: 2048 });
const access = { accessToken: 'token-123', userId: 'user-456', email: 'owner@example.com' };

const issuedTo = (keys: KeyPair, days = 365) =>
  toPem(
    selfSignedCertificate({
      subject: { commonName: 'issued' },
      publicKey: keys.publicKey,
      privateKey: samsung.privateKey,
      days,
    }),
    'CERTIFICATE',
  );

const lines: string[] = [];
const made: KeyPair[] = [];

const order = (over: Record<string, unknown> = {}) => ({
  access,
  duid: '1900A2C4D6E8',
  log: (line: string) => lines.push(line),
  generateKeys: () => {
    const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
    made.push(keys);
    return keys;
  },
  ...over,
});

beforeEach(() => {
  lines.length = 0;
  made.length = 0;
  rmSync(SAMSUNG_PROFILE, { recursive: true, force: true });
  vi.mocked(keptDuids).mockReturnValue([]);
  vi.mocked(issueAuthor).mockImplementation(async () => issuedTo(made.at(-1) as KeyPair));
  vi.mocked(issueDistributor).mockImplementation(async () => ({
    certificate: issuedTo(made.at(-1) as KeyPair),
    deviceProfile: '<Profile />',
  }));
});

describe('requestCertificates', () => {
  it('keeps each certificate Samsung issued with the authority that issued it', async () => {
    await requestCertificates(order());

    expect(readFileSync(SAMSUNG_FILES.authorChain, 'utf8')).toContain(VD_AUTHOR_CA);
    expect(readFileSync(SAMSUNG_FILES.distributorChain, 'utf8')).toContain(VD_PUBLIC_CA);
    expect(readFileSync(SAMSUNG_FILES.deviceProfile, 'utf8')).toBe('<Profile />');
  });

  it('keeps each private key readable by its owner alone', async () => {
    await requestCertificates(order());

    expect(statSync(SAMSUNG_FILES.authorKey).mode & 0o777).toBe(0o600);
    expect(statSync(SAMSUNG_FILES.distributorKey).mode & 0o777).toBe(0o600);
  });

  it('asks for the set by its DUID, after the empty package id', async () => {
    await requestCertificates(order());

    const csr = vi.mocked(issueDistributor).mock.calls[0]?.[1] ?? '';
    const der = Buffer.from(csr.replaceAll(/-----[A-Z ]+-----|\s/g, ''), 'base64').toString(
      'latin1',
    );
    expect(der).toContain('URN:tizen:packageid=');
    expect(der).toContain('URN:tizen:deviceid=1900A2C4D6E8');
    expect(der).toContain('owner@example.com');
  });

  it('lists every set listed before beside the new one, each once', async () => {
    vi.mocked(keptDuids).mockReturnValue(['AB12CD34EF56', '1900A2C4D6E8']);

    const obtained = await requestCertificates(order());

    expect(obtained.duids).toEqual(['AB12CD34EF56', '1900A2C4D6E8']);
    expect(lines.at(-1)).toBe(
      'asking Samsung for a distributor certificate for AB12CD34EF56, 1900A2C4D6E8',
    );
  });

  it('answers where it kept them and until when each is valid', async () => {
    const obtained = await requestCertificates(order());

    const author = new X509Certificate(readFileSync(SAMSUNG_FILES.authorChain));
    expect(obtained.authorUntil).toEqual(new Date(author.validTo));
    expect(obtained.distributorUntil.getTime()).toBeGreaterThan(Date.now());
  });

  it('keeps an author certificate that is still valid, and asks for the distributor alone', async () => {
    await requestCertificates(order());
    vi.mocked(issueAuthor).mockClear();

    await requestCertificates(order());

    expect(issueAuthor).not.toHaveBeenCalled();
    expect(issueDistributor).toHaveBeenCalledTimes(2);
  });

  it('asks for a new author certificate once the kept one has run out', async () => {
    await requestCertificates(order());
    vi.mocked(issueAuthor).mockClear();
    vi.setSystemTime(Date.now() + 400 * 86_400_000);

    await requestCertificates(order());

    expect(issueAuthor).toHaveBeenCalledOnce();
  });

  it('refuses a certificate Samsung issued for another key', async () => {
    const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
    vi.mocked(issueAuthor).mockResolvedValue(issuedTo(other));

    await expect(requestCertificates(order())).rejects.toThrow(
      'Samsung answered the author request with a certificate for another key',
    );
  });

  it('refuses a sign-in that named no address for the account', async () => {
    const anonymous = { ...access, email: null };

    await expect(requestCertificates(order({ access: anonymous }))).rejects.toThrow(
      'the sign-in named no address for the Samsung account',
    );
  });

  it('makes its own keys when it is handed no way to', async () => {
    vi.mocked(issueAuthor).mockRejectedValue(new Error('stop after the keys'));

    const asked = requestCertificates({ access, duid: '1900A2C4D6E8', log: () => {} });

    await expect(asked).rejects.toThrow('stop after the keys');
    expect(vi.mocked(issueAuthor).mock.calls[0]?.[1]).toContain('BEGIN CERTIFICATE REQUEST');
  });
});
