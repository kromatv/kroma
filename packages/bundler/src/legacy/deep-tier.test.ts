import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lowerJs, syntaxAboveDeepFloor } from './deep-tier';

function script(js: string): string {
  const path = join(mkdtempSync(join(tmpdir(), 'kroma-deep-')), 'index.js');
  writeFileSync(path, js);
  return path;
}

describe('syntaxAboveDeepFloor', () => {
  it('passes the ES5 and M47-era syntax Babel leaves alone', () => {
    // A template literal and for-of are M41 and M38: Babel leaves both alone,
    // and the walk must not mistake them for something a 2017 set cannot parse.
    const code = 'var a = function (x) { return `plain`; };for (var k of []) a(k);';
    expect(syntaxAboveDeepFloor(code)).toEqual([]);
  });

  it.each([
    ['let x = 1;', 'let declaration'],
    ['const x = 1;', 'const declaration'],
    ['var C = class {};', 'class'],
    ['class D {}', 'class'],
    ['var { a } = b;', 'destructuring'],
    ['var [a] = b;', 'destructuring'],
    ['function f(a = 1) {}', 'default parameter'],
  ])('flags %j', (code, expected) => {
    expect(syntaxAboveDeepFloor(code)).toEqual([expected]);
  });

  it('does not flag generated code sitting in a string literal', () => {
    const code = 'var w = "const input = payload.value;";var y = "class Foo {}";';
    expect(syntaxAboveDeepFloor(code)).toEqual([]);
  });
});

describe('lowerJs', () => {
  // The bundle is a sloppy-mode IIFE, so the round trip is the assertion that
  // matters: whatever Babel leaves behind has to satisfy the same walk that
  // guards the build.
  const BUNDLE = `(function () {
    class Player { constructor(a = 1) { this.a = a; } }
    let { x, y } = { x: 1, y: 2 };
    const parts = [...[x, y]];
    for (const p of parts) new Player(p);
    function* steps() { yield 1; }
    steps();
  })();`;

  it('leaves nothing above the floor', async () => {
    expect(syntaxAboveDeepFloor(BUNDLE).length).toBeGreaterThan(0);
    const path = script(BUNDLE);
    await lowerJs(path, 47);
    expect(syntaxAboveDeepFloor(readFileSync(path, 'utf8'))).toEqual([]);
  });

  it('keeps the file executable, and its behaviour', async () => {
    const path = script(`${BUNDLE}\nglobalThis.__deepResult = [1, 2].map((n) => n * 2).join();`);
    await lowerJs(path, 47);
    const lowered = readFileSync(path, 'utf8');
    new Function(lowered)();
    expect((globalThis as { __deepResult?: string }).__deepResult).toBe('2,4');
  });

  it('refuses a file it cannot parse, rather than emitting it unchanged', async () => {
    await expect(lowerJs(script('function ('), 47)).rejects.toThrow();
  });
});
