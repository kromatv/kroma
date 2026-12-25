import { parseSync } from 'vite';
import { expect, it } from 'vitest';
import { callsOnLoad } from './calls-on-load';

const calls = (code: string) => callsOnLoad(parseSync('module.js', code).program);

it('counts what a module calls and builds as it loads, however deep', () => {
  expect(calls('export const schema = z.object({ id: z.string(), at: [new Date()] });')).toBe(3);
  expect(calls('if (ready) { start(); }')).toBe(1);
});

it('leaves out what waits for a function to be called', () => {
  expect(
    calls(
      'const a = () => b(c()); function d() { e(); } const f = function () { g(); }; class H { i() { j(); } }',
    ),
  ).toBe(0);
});

it('finds no call in a module that only declares', () => {
  expect(calls("import { a } from 'a'; export const b = { a, c: null };")).toBe(0);
});
