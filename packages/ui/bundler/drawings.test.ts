import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { drawingCall } from './drawings';

let dir = '';

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-ui-drawings-'));
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

function icon(source: string): string {
  const file = join(dir, 'Icon.mjs');
  writeFileSync(file, source);
  return file;
}

const webIcon = (kind: string, ...paths: object[]) =>
  icon(
    [
      `const __iconNode = ${JSON.stringify(paths.map((path) => ['path', path]))};`,
      `const IconMark = createReactComponent("${kind}", "mark", "Mark", __iconNode);`,
    ].join('\n'),
  );

describe('drawingCall', () => {
  it('writes the strokes of an outline as one path', () => {
    const file = webIcon('outline', { d: 'M1 1h1', key: 'svg-0' }, { d: 'M2 2h1', key: 'svg-1' });

    expect(drawingCall(file)).toBe('outline("mark", "M1 1h1M2 2h1")');
  });

  it('reads the React Native package, which writes the paths in the call', () => {
    const file = icon(
      'var IconMark = createReactNativeComponent("outline", "mark", "Mark", [["path", { "d": "M1 1h1" }]]);',
    );

    expect(drawingCall(file)).toBe('outline("mark", "M1 1h1")');
  });

  it('keeps a path with paint of its own apart, in its place', () => {
    const dot = { d: 'M2 2h1', fill: 'currentColor', key: 'svg-1' };
    const file = webIcon('outline', { d: 'M1 1h1' }, dot, { d: 'M3 3h1' }, { d: 'M4 4h1' });

    expect(drawingCall(file)).toBe(
      'outline("mark", "M1 1h1", {"d":"M2 2h1","fill":"currentColor"}, "M3 3h1M4 4h1")',
    );
  });

  it('keeps solid shapes apart, since one may cut a hole in another', () => {
    const file = webIcon('filled', { d: 'M1 1h1' }, { d: 'M2 2h1' });

    expect(drawingCall(file)).toBe('filled("mark", "M1 1h1", "M2 2h1")');
  });

  it.each([
    ['a file that is no icon', 'export {};'],
    ['a shape that is no path', 'createReactComponent("outline", "x", "X", [["circle", {}]]);'],
    [
      'a stroke placed by the one before',
      'createReactComponent("outline", "x", "X", [["path", {"d": "m1 1"}]]);',
    ],
  ])('stops the build at %s', (_, source) => {
    expect(() => drawingCall(icon(source))).toThrow(/does not read as a Tabler icon/);
  });
});
