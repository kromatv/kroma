import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { perfBuild } from './command';

vi.mock('./command', () => ({ perfBuild: vi.fn() }));

const { argv } = process;

beforeEach(async () => {
  vi.resetModules();
  vi.mocked(perfBuild).mockResolvedValue('| Production build | 10.00 s |');
  vi.spyOn(console, 'log').mockReturnValue();
  process.argv = ['bun', 'cli.ts', '--runs', '1'];
});

afterEach(() => {
  process.argv = argv;
});

it('prints what the command it was typed as measured', async () => {
  vi.spyOn(process, 'once').mockReturnThis();

  await import('./cli');

  expect(perfBuild).toHaveBeenCalledWith(['--runs', '1']);
  expect(vi.mocked(console.log).mock.calls).toEqual([['| Production build | 10.00 s |']]);
});

it('ends as a stopped command does on Ctrl+C', async () => {
  const pressed = new Map<string | symbol, () => void>();
  const exit = vi.spyOn(process, 'exit').mockReturnThis();
  vi.spyOn(process, 'once').mockImplementation((signal, stop) => {
    pressed.set(signal, stop);
    return process;
  });
  await import('./cli');

  pressed.get('SIGINT')?.();

  expect(exit).toHaveBeenCalledWith(130);
});
