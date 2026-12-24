import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BenchReport } from '../../src/bench/report';
import { type Build, buildAt, buildHere, weigh } from './builds';
import { measure, type Plan } from './measure';
import type { Surface } from './surfaces';

vi.mock('./builds');

const WEIGHT = { js: 3, jsGzip: 2, css: 1 };

const report = (mount: number, yardstick = 1): BenchReport => ({
  yardstick,
  scenes: [{ id: 'card', mount, update: 1 }],
  failed: {},
});

const surface = (over: Partial<Surface> = {}): Surface => ({
  name: 'desktop',
  about: 'a window',
  built: true,
  slower: 1,
  run: async (_, { build }) => report(build === 0 ? 10 : 20),
  ...over,
});

const unsteady: Surface['run'] = async (_, { build }) => report(10, build === 0 ? 0.5 : 0.8);

const plan = (over: Partial<Plan>): Plan => ({
  surfaces: [surface()],
  ref: null,
  only: '',
  runs: 1,
  ...over,
});

function builds(here: Build, before: Build) {
  vi.mocked(buildHere).mockResolvedValue(here);
  vi.mocked(buildAt).mockResolvedValue(before);
  vi.mocked(weigh).mockImplementation(({ dir }) => (dir ? WEIGHT : null));
  vi.spyOn(console, 'error').mockReturnValue();
}

afterEach(() => vi.resetAllMocks());

describe('measure', () => {
  it('measures the working tree on each surface', async () => {
    builds({ name: 'here', dir: '/here' }, { name: 'main', dir: '/main' });

    const results = await measure(plan({ surfaces: [surface(), surface({ name: 'tv' })] }));

    expect(results).toEqual([
      {
        name: 'here',
        weight: WEIGHT,
        measured: [
          { surface: 'desktop', runs: [report(10)] },
          { surface: 'tv', runs: [report(10)] },
        ],
      },
    ]);
    expect(buildAt).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenLastCalledWith('tv: run 1 of 1');
  });

  it('takes turns between a branch and the working tree', async () => {
    builds({ name: 'here', dir: '/here' }, { name: 'main', dir: '/main' });
    const asked: number[] = [];
    const run: Surface['run'] = async (_, { build, only }) => {
      asked.push(build);
      expect(only).toBe('card');
      return report(asked.length);
    };

    const results = await measure(
      plan({ ref: 'main', only: 'card', runs: 3, surfaces: [surface({ run })] }),
    );

    expect(buildAt).toHaveBeenCalledWith('main');
    expect(asked).toEqual([0, 1, 0, 1, 0, 1]);
    expect(results.map(({ name }) => name)).toEqual(['main', 'here']);
    expect(results.map(({ measured }) => measured[0]?.runs)).toEqual([
      [report(1), report(3), report(5)],
      [report(2), report(4), report(6)],
    ]);
  });

  it('counts both builds at the best speed the computer had, as the device would take', async () => {
    builds({ name: 'here', dir: '/here' }, { name: 'main', dir: '/main' });

    const results = await measure(
      plan({ ref: 'main', surfaces: [surface({ slower: 4, run: unsteady })] }),
    );

    const mounts = results.map(({ measured }) => measured[0]?.runs[0]?.scenes[0]?.mount);
    expect(mounts).toEqual([20, 20]);
  });

  it('builds nothing for an app that is already installed', async () => {
    builds({ name: 'here', dir: '/here' }, { name: 'main', dir: '/main' });

    const [result] = await measure(
      plan({ surfaces: [surface({ name: 'android', built: false })] }),
    );

    expect(buildHere).not.toHaveBeenCalled();
    expect(result).toMatchObject({ name: 'the installed app', weight: null });
  });

  it.each([
    { ref: 'main', surfaces: [surface({ built: false })] },
    { ref: null, surfaces: [surface(), surface({ built: false })] },
  ])('refuses to set an installed app beside a build', async (over) => {
    await expect(measure(plan(over))).rejects.toThrow('measured alone');
  });
});
