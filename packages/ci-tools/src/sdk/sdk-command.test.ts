import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { root } from '../root';
import { breaks } from './breaks/breaks-command';
import { checkModules } from './module-checks';
import { main } from './sdk-command';
import { smoke } from './smoke';
import { stage } from './stage';

vi.mock('./breaks/breaks-command', () => ({ breaks: vi.fn() }));
vi.mock('./module-checks', () => ({ checkModules: vi.fn() }));
vi.mock('./smoke', () => ({ smoke: vi.fn() }));
vi.mock('./stage', () => ({ stage: vi.fn() }));

const OUT = join(root, 'dist', 'sdk');

beforeEach(() => {
  vi.stubEnv('VERSION', '');
  vi.stubEnv('GITHUB_BASE_REF', 'release/0.2');
  vi.spyOn(console, 'log').mockReturnValue();
});

describe('sdk', () => {
  it('stages the version it is given, or the one in the environment', async () => {
    await main(['stage', '--version', '0.2.0', '--out', '/staged']);
    vi.stubEnv('VERSION', '0.3.0');
    await main(['stage']);

    expect(vi.mocked(stage).mock.calls).toEqual([
      [{ version: '0.2.0', out: '/staged' }],
      [{ version: '0.3.0', out: OUT }],
    ]);
  });

  it('refuses to stage without a version', async () => {
    await expect(main(['stage'])).rejects.toThrow('--version X.Y.Z is required');
  });

  it('compares for the branch the change goes to, or the one it is given', async () => {
    await main(['breaks']);
    await main(['breaks', '--out', '/staged', '--ref', 'main']);

    expect(vi.mocked(breaks).mock.calls).toEqual([
      [{ out: OUT, ref: 'release/0.2' }],
      [{ out: '/staged', ref: 'main' }],
    ]);
  });

  it('smokes with a Rust toolchain unless told otherwise', async () => {
    await main(['smoke']);
    await main(['smoke', '--no-rust']);

    expect(vi.mocked(smoke).mock.calls).toEqual([
      [{ out: OUT, rust: true }],
      [{ out: OUT, rust: false }],
    ]);
  });

  it('checks the modules beside this repository, or where it is told', async () => {
    await main(['modules', 'components']);
    await main(['modules', 'pages', '--dir', '/elsewhere', '--out', '/staged']);

    expect(vi.mocked(checkModules).mock.calls).toEqual([
      [{ leg: 'components', dir: join(root, '..', 'modules'), out: OUT }],
      [{ leg: 'pages', dir: '/elsewhere', out: '/staged' }],
    ]);
  });

  it('refuses a check of the modules it does not know', async () => {
    await expect(main(['modules', 'lint'])).rejects.toThrow(
      'usage: bun run ci sdk modules <pages|crates|components>',
    );
  });

  it('says how to use it for any other word', async () => {
    await expect(main(['publish'])).rejects.toThrow(
      'usage: bun run ci sdk <stage|breaks|smoke|modules>',
    );
  });
});
