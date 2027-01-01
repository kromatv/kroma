import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlatformOptions } from '../platform';
import { RefusedChain } from './install-failure';
import type { SigningProfile } from './profiles';
import { samsungWhenRefused } from './samsung-when-refused';

const { issuedOnTheSpot, readSamsungProfile, coversSet } = vi.hoisted(() => ({
  issuedOnTheSpot: vi.fn(
    async (_duid: string | null, _log: unknown): Promise<SigningProfile | null> => null,
  ),
  readSamsungProfile: vi.fn((): SigningProfile | null => null),
  coversSet: vi.fn((_duid: string) => false),
}));
vi.mock('./samsung/issued-on-the-spot', () => ({ issuedOnTheSpot }));
vi.mock('./samsung/profile', () => ({ readSamsungProfile, coversSet }));

const DUID = '1900A2C4D6E8';

const issued: SigningProfile = {
  name: 'samsung',
  author: { key: '/kept/author.key', chain: '/kept/author.pem' },
};
const studio: SigningProfile = {
  name: 'samsung',
  author: { archive: '/studio/author.p12', password: 'x' },
};

const refusal = new RefusedChain('the set refused that chain', DUID);
const lines: string[] = [];
const log = (line: string) => void lines.push(line);
const install = vi.fn(async (_profile: SigningProfile): Promise<PlatformOptions> => ({}));

beforeEach(() => {
  lines.length = 0;
  install.mockReset();
  issuedOnTheSpot.mockReset();
  readSamsungProfile.mockReset();
  coversSet.mockReset();
  install.mockResolvedValue({});
  issuedOnTheSpot.mockResolvedValue(null);
  readSamsungProfile.mockReturnValue(null);
  coversSet.mockReturnValue(false);
});

describe('samsungWhenRefused', () => {
  it('asks Samsung nothing when the set takes the profile chosen', async () => {
    install.mockResolvedValue({ profile: 'KROMA' });

    const settled = await samsungWhenRefused({ log }, studio, install);

    expect(settled).toEqual({ profile: 'KROMA' });
    expect(install.mock.calls).toEqual([[studio]]);
    expect(issuedOnTheSpot).not.toHaveBeenCalled();
  });

  it('asks Samsung for the set that refused a profile made for another one, and installs', async () => {
    install.mockRejectedValueOnce(refusal);
    issuedOnTheSpot.mockResolvedValue(issued);

    await samsungWhenRefused({ log }, studio, install);

    expect(coversSet).toHaveBeenCalledWith(DUID);
    expect(issuedOnTheSpot).toHaveBeenCalledWith(DUID, log);
    expect(install.mock.calls).toEqual([[studio], [issued]]);
  });

  it('forgets the profile the set refused once it took the one from Samsung', async () => {
    install.mockRejectedValueOnce(refusal);
    issuedOnTheSpot.mockResolvedValue(issued);

    const settled = await samsungWhenRefused({ log }, studio, install);

    expect({ profile: 'KROMA', ...settled }).toEqual({ profile: undefined });
  });

  it('remembers the other author the set turned out to want after Samsung answered', async () => {
    install.mockRejectedValueOnce(refusal).mockResolvedValueOnce({ profile: 'salon' });
    issuedOnTheSpot.mockResolvedValue(issued);

    expect(await samsungWhenRefused({ log }, studio, install)).toEqual({ profile: 'salon' });
  });

  it('signs with the certificates kept for the set before it asks for new ones', async () => {
    install.mockRejectedValueOnce(refusal);
    coversSet.mockReturnValue(true);
    readSamsungProfile.mockReturnValue(issued);

    await samsungWhenRefused({ log }, studio, install);

    expect(install.mock.calls).toEqual([[studio], [issued]]);
    expect(issuedOnTheSpot).not.toHaveBeenCalled();
  });

  it("gives the refusal when the set refused Samsung's own certificates for it", async () => {
    install.mockRejectedValue(refusal);
    coversSet.mockReturnValue(true);
    readSamsungProfile.mockReturnValue(issued);

    await expect(samsungWhenRefused({ log }, issued, install)).rejects.toBe(refusal);

    expect(install).toHaveBeenCalledOnce();
    expect(issuedOnTheSpot).not.toHaveBeenCalled();
  });

  it('gives the refusal when nobody can sign in to Samsung from here', async () => {
    install.mockRejectedValue(refusal);

    await expect(samsungWhenRefused({ log }, studio, install)).rejects.toBe(refusal);

    expect(install).toHaveBeenCalledOnce();
  });

  it('says why before it asks Samsung', async () => {
    install.mockRejectedValueOnce(refusal);
    issuedOnTheSpot.mockImplementation(async () => {
      log('Samsung is asked');
      return issued;
    });

    await samsungWhenRefused({ log }, { ...studio, name: 'KROMA' }, install);

    expect(lines).toEqual([
      'the set refused profile KROMA: it takes only a certificate Samsung issued for it',
      'Samsung is asked',
    ]);
  });

  it('gives the refusal, and says what went wrong, when nobody signed in to Samsung', async () => {
    install.mockRejectedValue(refusal);
    issuedOnTheSpot.mockRejectedValue(new Error('nobody signed in to Samsung within five minutes'));

    await expect(samsungWhenRefused({ log }, studio, install)).rejects.toBe(refusal);

    expect(lines.at(-1)).toBe('nobody signed in to Samsung within five minutes');
    expect(install).toHaveBeenCalledOnce();
  });

  it('looks for no kept certificate for a set that did not say its DUID', async () => {
    const unnamed = new RefusedChain('the set refused that chain', null);
    install.mockRejectedValue(unnamed);

    await expect(samsungWhenRefused({ log }, studio, install)).rejects.toBe(unnamed);

    expect(coversSet).not.toHaveBeenCalled();
    expect(issuedOnTheSpot).toHaveBeenCalledWith(null, log);
  });

  it('says what the set answered to the certificates of Samsung when it refuses them too', async () => {
    const otherAuthor = new Error('another author signed the KROMA already on this set');
    install.mockRejectedValueOnce(refusal).mockRejectedValueOnce(otherAuthor);
    issuedOnTheSpot.mockResolvedValue(issued);

    await expect(samsungWhenRefused({ log }, studio, install)).rejects.toBe(otherAuthor);

    expect(install).toHaveBeenCalledTimes(2);
  });

  it('asks Samsung nothing for a failure that is not about the certificate', async () => {
    const full = new Error('the install failed: no space left on device');
    install.mockRejectedValue(full);

    await expect(samsungWhenRefused({ log }, studio, install)).rejects.toBe(full);

    expect(issuedOnTheSpot).not.toHaveBeenCalled();
  });
});
