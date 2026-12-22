import { describe, expect, it } from 'vitest';
import { legacyBuild, type TvTarget } from './tv-target';

const WEBOS: TvTarget = { platform: 'webos', port: 5175, legacyChrome: 53 };
const TIZEN: TvTarget = { platform: 'tizen', port: 5174, legacyChrome: 63, deepLegacyChrome: 47 };

describe('the only legacy tier of a target', () => {
  it('writes the gate, and is what every older engine falls back to', () => {
    expect(legacyBuild(WEBOS, 'legacy')).toEqual({
      dir: 'legacy',
      entry: 'src/main.legacy.ts',
      chrome: 53,
      gate: [{ dir: 'legacy' }],
    });
  });
});

describe('a target with two legacy tiers', () => {
  it('leaves the gate to the one built last', () => {
    expect(legacyBuild(TIZEN, 'legacy')).toMatchObject({ chrome: 63, gate: undefined });
  });

  it('chooses between them by custom properties', () => {
    const { chrome, entry, gate } = legacyBuild(TIZEN, 'deep');

    expect({ chrome, entry }).toEqual({ chrome: 47, entry: 'src/main.deep.ts' });
    expect(gate).toEqual([
      { dir: 'legacy', probe: expect.stringContaining("supports('color', 'var(--k)')") },
      { dir: 'deep' },
    ]);
  });
});

it('refuses a tier the target set no floor for', () => {
  expect(() => legacyBuild(WEBOS, 'deep')).toThrow('tv.target for webos has no deep chrome floor');
  expect(() => legacyBuild({ platform: 'web', port: 1 }, 'legacy')).toThrow(
    'tv.target for web has no legacy chrome floor',
  );
});
