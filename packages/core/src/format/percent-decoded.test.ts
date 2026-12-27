import { expect, it } from 'vitest';
import { percentDecoded } from './percent-decoded';

it.each([
  ['Denis%20Villeneuve', 'Denis Villeneuve'],
  ['Amélie', 'Amélie'],
  ['100%', '100%'],
  ['%E0%A4%A', '%E0%A4%A'],
])('reads %s as %s', (text, read) => {
  expect(percentDecoded(text)).toBe(read);
});
