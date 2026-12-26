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

it.each([
  ['the build number it is given', ['1.2.3', '3500000'], 3_500_000],
  ['the minutes since 2020 when it is given none', ['1.2.3'], 7],
  ['the minutes since 2020 when the run resolved none', ['1.2.3', ''], 7],
])('stamps the version and %s', async (_, args, build) => {
  vi.useFakeTimers({ now: new Date('2020-01-01T00:07:59Z') });

  await stamp(...args);

  const [path, written] = fs.writeFileSync.mock.calls[0] ?? [];
  expect(path).toBe('clients/mobile/app.json');
  expect(JSON.parse(written)).toEqual({
    expo: {
      name: 'KROMA',
      version: '1.2.3',
      ios: { supportsTablet: true, buildNumber: String(build) },
      android: { package: 'tv.kroma', versionCode: build * 10 },
    },
  });
});

it.each([[['1.2']], [[]]])('writes nothing when given %j', async (args) => {
  await expect(stamp(...args)).rejects.toThrow('exit 1');

  expect(fs.writeFileSync).not.toHaveBeenCalled();
});
