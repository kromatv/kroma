import { expect, it } from 'vitest';
import { initials } from './initials';

it.each([
  ['George MacKay', 'GM'],
  ['  Mary  Elizabeth Winstead ', 'MW'],
  ['Zendaya', 'Z'],
  ['élodie yung', 'ÉY'],
  ['  ', '?'],
])('reads %j as %s', (name, read) => {
  expect(initials(name)).toBe(read);
});
