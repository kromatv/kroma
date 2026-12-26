import { beforeEach, expect, it, vi } from 'vitest';

const fs = vi.hoisted(() => ({ readFileSync: vi.fn(), writeFileSync: vi.fn() }));
vi.mock('node:fs', () => fs);

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Error(`exit ${code}`);
  });
  const expo = { name: 'KROMA', ios: { supportsTablet: true }, android: { package: 'tv.kroma' } };
  fs.readFileSync.mockReturnValue(JSON.stringify({ expo }));
});

function stamp(...args: string[]) {
  vi.resetModules();
  process.argv = ['bun', 'stamp-mobile-version.ts', ...args];
  return import('./stamp-mobile-version.ts');
}

it('writes the version and the build number each store compares', async () => {
  await stamp('1.2.3', '3500000');

  const [path, written] = fs.writeFileSync.mock.calls[0] ?? [];
  expect(path).toBe('clients/mobile/app.json');
  expect(JSON.parse(written)).toEqual({
    expo: {
      name: 'KROMA',
      version: '1.2.3',
      ios: { supportsTablet: true, buildNumber: '3500000' },
      android: { package: 'tv.kroma', versionCode: 35_000_000 },
    },
  });
});

it.each([
  [['1.2'], 'exit 1'],
  [[], 'exit 1'],
  [['1.2.3', ''], 'Android build number'],
])('writes nothing when given %j', async (args, refusal) => {
  await expect(stamp(...args)).rejects.toThrow(refusal);

  expect(fs.writeFileSync).not.toHaveBeenCalled();
});
