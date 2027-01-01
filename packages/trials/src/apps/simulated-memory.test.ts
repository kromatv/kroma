import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { emptyFolder } from '../programs.fixture';
import { keepWholeFilms } from './simulated-memory';

function homeWith(player: string, program: string) {
  const home = emptyFolder();
  const file = join(home, 'build', 'runtimes', 'a1', player);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, program);
  return { home, file };
}

it.each(['app/librn-tizen-simulator-shims.so', 'host/react-native-webos'])(
  'takes the limit off what the player of %s keeps',
  (player) => {
    const { home, file } = homeWith(player, 'idle\0cache-secs\x0030\0');

    keepWholeFilms(home);
    keepWholeFilms(home);

    expect(readFileSync(file, 'utf8')).toBe('idle\0cache-none\x0030\0');
  },
);

it('leaves a player without that limit as it is', () => {
  const { home, file } = homeWith('host/react-native-webos', 'idle\0');

  keepWholeFilms(home);

  expect(readFileSync(file, 'utf8')).toBe('idle\0');
});

it('waits for a simulator that is not there yet', () => {
  expect(() => keepWholeFilms(emptyFolder())).not.toThrow();
});
