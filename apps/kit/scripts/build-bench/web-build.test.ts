import { expect, it, vi } from 'vitest';
import { weigh } from '../bench/builds';
import { webBuild } from './web-build';

const execFile = vi.hoisted(() => vi.fn());

vi.mock('node:child_process', () => ({ execFile }));
vi.mock('../bench/builds', () => ({ weigh: vi.fn() }));

it('times the build of the web client and weighs what it wrote', async () => {
  execFile.mockImplementation((...call) => call.at(-1)(null, { stdout: '' }));
  vi.mocked(weigh).mockReturnValue({ js: 3, jsGzip: 2, css: 1 });

  const built = await webBuild('/repo');

  const [command, args, { cwd }] = execFile.mock.calls[0] ?? [];
  expect([command, ...args]).toEqual(['bun', 'x', 'vite', 'build']);
  expect(cwd).toBe('/repo/clients/web');
  expect(vi.mocked(weigh)).toHaveBeenCalledWith({
    name: '/repo',
    dir: '/repo/clients/web/dist/client',
  });
  expect(built).toEqual({ build: expect.any(Number), jsGzip: 2, css: 1 });
});
