import { expect, it } from 'vitest';
import { fakePrograms } from './programs.fixture';
import { run } from './run';

it('gives what a program printed', () => {
  fakePrograms({ parrot: 'echo "$1"' });

  expect(run('parrot', ['hello'])).toBe('hello\n');
});

it('says what a program complained of', () => {
  fakePrograms({ parrot: 'echo "no seeds" >&2; exit 3' });

  expect(() => run('parrot', ['eat'])).toThrow('parrot eat ended with 3\nno seeds');
});

it('says which program is not there', () => {
  expect(() => run('a-program-nobody-has', [])).toThrow(/^a-program-nobody-has: /);
});
