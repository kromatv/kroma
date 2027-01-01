import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SALON } from '../../shared/television.fixture';
import type { Tool } from '../../toolchain/detect';
import type { InstallContext } from '../platform';
import { installTizen, parseSdbSerial } from './install';
import { RefusedChain } from './install-failure';
import type { TizenPackage } from './package-manifest';
import type { SigningProfile } from './profiles';

const widget: TizenPackage = { type: 'wgt', packageId: 'KromaTV001', appId: 'KromaTV001.KROMA' };
const native: TizenPackage = { type: 'tpk', packageId: 'tv.kroma.app', appId: 'tv.kroma.app' };

const {
  run,
  runOk,
  locate,
  requireTool,
  installOverSdb,
  profileFor,
  resign,
  readDuid,
  readProfile,
  rm,
  eitherAuthor,
  samsungWhenRefused,
  reach,
} = vi.hoisted(() => ({
  run: vi.fn(async (_command: readonly string[], _options?: unknown) => ({ code: 0, output: '' })),
  runOk: vi.fn(async (_command: readonly string[], _options?: unknown) => ''),
  locate: vi.fn((_tool: unknown): string | null => '/tizen-studio/tools/sdb'),
  requireTool: vi.fn((_tool: unknown) => ''),
  installOverSdb: vi.fn(
    async (_context: unknown, _artifact: string, _package: unknown, _profile: unknown) => {},
  ),
  profileFor: vi.fn(async (_host: string, _log: unknown) => ({ name: 'kroma' }) as SigningProfile),
  resign: vi.fn(async (_artifact: string, _profile: unknown, _log: unknown) => ({
    path: '/tmp/kroma-tizen-1/KROMA.wgt',
    staged: false,
    package: {} as TizenPackage,
  })),
  readDuid: vi.fn(async (_sdb: string, _log: unknown): Promise<string | null> => null),
  readProfile: vi.fn(async (_name?: string): Promise<SigningProfile | null> => null),
  rm: vi.fn(async (_path: string, _options?: unknown) => {}),
  reach: vi.fn(async (_host: string) => ({ close: () => {} })),
  eitherAuthor: vi.fn(
    async (
      _context: unknown,
      chosen: SigningProfile,
      install: (profile: SigningProfile) => Promise<void>,
    ) => {
      await install(chosen);
      return {};
    },
  ),
  samsungWhenRefused: vi.fn(
    async (
      _context: unknown,
      chosen: SigningProfile,
      install: (profile: SigningProfile) => Promise<unknown>,
    ) => install(chosen),
  ),
}));
vi.mock('../../shared/run', () => ({ run, runOk }));
vi.mock('../../toolchain/detect', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  locate,
  requireTool,
}));
vi.mock('./native', () => ({ installOverSdb }));
vi.mock('./signing', () => ({ profileFor, resign, readDuid }));
vi.mock('./profiles', () => ({ readProfile }));
vi.mock('./either-author', () => ({ eitherAuthor }));
vi.mock('./samsung-when-refused', () => ({ samsungWhenRefused }));
vi.mock('./reach', () => ({ reach }));
vi.mock('node:fs/promises', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  rm,
}));

const devices = [
  'List of devices attached ',
  '192.168.1.31:26101\tdevice\tUE50AU7172',
  '192.168.1.44:26101\toffline\tunknown',
  '192.168.1.45:26101\tdevice\tQE55Q60B',
  'emulator-26101\tdevice\tT-samsung-9.0-x86',
].join('\n');

const salon = { ...SALON, name: '[TV] Salon', note: 'developer mode on' };

const context = (overrides: Partial<InstallContext> = {}): InstallContext => ({
  tv: salon,
  artifact: '/out/KROMA-tizen-0.1.33.wgt',
  log: () => {},
  launch: true,
  options: {},
  ...overrides,
});

const studio = (overrides: Partial<InstallContext> = {}): InstallContext =>
  context({ options: { native: false }, ...overrides });

const SDB = '/tizen-studio/tools/sdb';
const TIZEN = '/tizen-studio/tools/ide/bin/tizen';

const argv = () => [
  ...runOk.mock.calls.map(([command]) => command),
  ...run.mock.calls.map(([command]) => command),
];

beforeEach(() => {
  run.mockReset();
  runOk.mockReset();
  locate.mockReset();
  requireTool.mockReset();
  installOverSdb.mockReset();
  profileFor.mockReset();
  resign.mockReset();
  readDuid.mockReset();
  readProfile.mockReset();
  rm.mockReset();
  locate.mockReturnValue(SDB);
  requireTool.mockImplementation((tool) => ((tool as Tool).id === 'sdb' ? SDB : TIZEN));
  runOk.mockImplementation(async (command) => (command.includes('devices') ? devices : ''));
  resign.mockResolvedValue({
    path: '/tmp/kroma-tizen-1/KROMA.wgt',
    staged: false,
    package: widget,
  });
});

describe('parseSdbSerial', () => {
  it('reads the serial the bridge gave the television at that address', () => {
    expect(parseSdbSerial(devices, '192.168.1.31')).toBe('192.168.1.31:26101');
  });

  it('finds the set that was asked for further down the list', () => {
    expect(parseSdbSerial(devices, '192.168.1.45')).toBe('192.168.1.45:26101');
  });

  it('answers nothing for a set the bridge sees as offline', () => {
    expect(parseSdbSerial(devices, '192.168.1.44')).toBeNull();
  });

  it('answers nothing for a host the bridge never connected to', () => {
    expect(parseSdbSerial(devices, '192.168.1.99')).toBeNull();
  });
});

describe('installTizen', () => {
  it('stops before signing, with what to do on the TV, when a set the scan found waiting still refuses', async () => {
    const waiting = {
      ...salon,
      nextStep: 'restart it: unplug the TV for 30 seconds',
      note: 'Developer mode on, host PC 192.168.1.85, but sdb stays closed until the TV restarts: unplug the TV for 30 seconds',
    };
    reach.mockRejectedValueOnce(new Error('sdb: could not reach 192.168.1.31:26101'));

    await expect(installTizen(context({ tv: waiting }))).rejects.toThrow(waiting.note);
    expect(profileFor).not.toHaveBeenCalled();
  });

  it('goes ahead with a set the scan found waiting once it answers', async () => {
    const waiting = { ...salon, nextStep: 'restart it: unplug the TV for 30 seconds' };

    await installTizen(context({ tv: waiting }));

    expect(reach).toHaveBeenCalledWith('192.168.1.31');
    expect(installOverSdb).toHaveBeenCalled();
  });

  it('asks a ready set nothing before it signs', async () => {
    await installTizen(context());

    expect(reach).not.toHaveBeenCalled();
  });

  it('signs the package with this machine before anything is pushed', async () => {
    await installTizen(context());

    expect(profileFor).toHaveBeenCalledWith('192.168.1.31', expect.any(Function));
    expect(resign).toHaveBeenCalledWith(
      '/out/KROMA-tizen-0.1.33.wgt',
      { name: 'kroma' },
      expect.any(Function),
    );
  });

  it('signs with the profile that was named instead of the active one', async () => {
    readProfile.mockResolvedValue({
      name: 'LUMA',
      author: { archive: '/certs/a.p12', password: 'x' },
    });

    await installTizen(context({ options: { profile: 'LUMA' } }));

    expect(readProfile).toHaveBeenCalledWith('LUMA');
    expect(profileFor).not.toHaveBeenCalled();
  });

  it('signs again with whichever author the set is offered next', async () => {
    const studioProfile: SigningProfile = {
      name: 'KROMA',
      author: { archive: '/studio/kroma.p12', password: 'x' },
    };
    eitherAuthor.mockImplementationOnce(async (_context, _chosen, install) => {
      await install(studioProfile);
      return { profile: 'KROMA' };
    });

    const settled = await installTizen(context());

    expect(resign).toHaveBeenCalledWith(
      '/out/KROMA-tizen-0.1.33.wgt',
      studioProfile,
      expect.any(Function),
    );
    expect(installOverSdb).toHaveBeenCalledWith(
      expect.anything(),
      '/tmp/kroma-tizen-1/KROMA.wgt',
      widget,
      'KROMA',
    );
    expect(settled).toEqual({ profile: 'KROMA' });
  });

  it('signs again with the certificates Samsung issued once the set refused the profile chosen', async () => {
    const issued: SigningProfile = {
      name: 'samsung',
      author: { key: '/kept/author.key', chain: '/kept/author.pem' },
    };
    const refusal = new RefusedChain('the set refused that chain', '1900A2C4D6E8');
    installOverSdb.mockRejectedValueOnce(refusal);
    samsungWhenRefused.mockImplementationOnce(async (_context, chosen, install) => {
      await expect(install(chosen)).rejects.toBe(refusal);
      await install(issued);
      return { profile: undefined };
    });

    const settled = await installTizen(context());

    expect(eitherAuthor.mock.calls.map(([, profile]) => profile.name)).toEqual([
      'kroma',
      'samsung',
    ]);
    expect(installOverSdb.mock.calls.map(([, , , profile]) => profile)).toEqual([
      'kroma',
      'samsung',
    ]);
    expect(settled).toEqual({ profile: undefined });
  });

  it('refuses a profile name this machine has no certificate for', async () => {
    await expect(installTizen(context({ options: { profile: 'LUMA' } }))).rejects.toThrow(
      'no signing profile called LUMA',
    );
  });

  it('talks the bridge itself, with the name of the profile that signed', async () => {
    await installTizen(context());

    expect(installOverSdb).toHaveBeenCalledWith(
      expect.anything(),
      '/tmp/kroma-tizen-1/KROMA.wgt',
      widget,
      'kroma',
    );
    expect(argv()).toEqual([]);
  });

  it("drives Tizen Studio's tools only when told to", async () => {
    await installTizen(studio());

    expect(installOverSdb).not.toHaveBeenCalled();
    expect(argv()).toContainEqual([
      TIZEN,
      'install',
      '-n',
      'KROMA.wgt',
      '--',
      '/tmp/kroma-tizen-1',
    ]);
  });

  it('installs and starts the native app by the names its manifest gives', async () => {
    resign.mockResolvedValue({
      path: '/tmp/kroma-tizen-1/KROMA.tpk',
      staged: false,
      package: native,
    });

    await installTizen(studio());

    expect(argv()).toContainEqual([
      TIZEN,
      'install',
      '-n',
      'KROMA.tpk',
      '--',
      '/tmp/kroma-tizen-1',
    ]);
    expect(argv()).toContainEqual([TIZEN, 'run', '-p', 'tv.kroma.app']);
  });

  it('drops every other target before it connects to this one', async () => {
    await installTizen(studio());

    expect(argv()).toContainEqual([SDB, 'disconnect']);
    expect(argv()).toContainEqual([SDB, 'connect', '192.168.1.31:26101']);
  });

  it('refuses a set the bridge does not hold as a device', async () => {
    runOk.mockImplementation(async () => 'List of devices attached');

    await expect(installTizen(studio())).rejects.toThrow(
      'the TV refused the connection: Developer mode must list this computer as the host PC, and the set must have been rebooted since',
    );
  });

  it('installs the signed widget by name, out of the directory it was staged in', async () => {
    await installTizen(studio());

    expect(argv()).toContainEqual([
      TIZEN,
      'install',
      '-n',
      'KROMA.wgt',
      '--',
      '/tmp/kroma-tizen-1',
    ]);
  });

  it('starts the app with the CLI once it is installed', async () => {
    await installTizen(studio());

    expect(argv()).toContainEqual([TIZEN, 'run', '-p', 'KromaTV001.KROMA']);
  });

  it('falls back to was_execute when the CLI cannot start the app', async () => {
    run.mockImplementation(async (command) =>
      command.includes('run') ? { code: 1, output: 'no device' } : { code: 0, output: '' },
    );

    await installTizen(studio());

    expect(argv()).toContainEqual([SDB, 'shell', '0', 'was_execute', 'KromaTV001.KROMA']);
  });

  it('leaves the app alone when the install was told not to launch', async () => {
    await installTizen(studio({ launch: false }));

    expect(argv().flat()).not.toContain('was_execute');
    expect(argv()).not.toContainEqual([TIZEN, 'run', '-p', 'KromaTV001.KROMA']);
  });

  it('reads the DUID off the set when it refused the signature', async () => {
    run.mockImplementation(async (command) =>
      command.includes('install')
        ? { code: 1, output: 'error: the certificate is not valid' }
        : { code: 0, output: '' },
    );
    readDuid.mockResolvedValue('1900A2C4D6E8');

    await expect(installTizen(studio())).rejects.toThrow('The DUID of this set is 1900A2C4D6E8.');
  });

  it('asks the set for no DUID when it failed for another reason than its signature', async () => {
    run.mockResolvedValue({ code: 1, output: 'no space left on device' });

    await expect(installTizen(studio())).rejects.toThrow('the install failed: no space left');
    expect(readDuid).not.toHaveBeenCalled();
  });

  it('deletes a widget it staged, whatever the install did', async () => {
    resign.mockResolvedValue({
      path: '/tmp/kroma-tizen-1/KROMA.wgt',
      staged: true,
      package: widget,
    });
    runOk.mockImplementation(async () => 'List of devices attached');

    await expect(installTizen(studio())).rejects.toThrow('the TV refused the connection');

    expect(rm).toHaveBeenCalledWith('/tmp/kroma-tizen-1', { recursive: true, force: true });
  });
});
