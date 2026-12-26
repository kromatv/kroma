import { describe, expect, it } from 'vitest';
import { regExpAboveFloor } from './regexp-floor';

describe('regExpAboveFloor', () => {
  it('names a unicode property escape the build turned into a RegExp call', () => {
    const code = 'var t = RegExp("^\\\\p{L}*\\\\d+$", "u");';

    expect(regExpAboveFloor(code, 53)).toEqual([
      '/^\\p{L}*\\d+$/u uses a unicode property escape (Chromium 64)',
    ]);
  });

  it('names the u flag below Chromium 50 and not above it, and the y flag of a literal', () => {
    const code = 'var t = new RegExp("a", "u");';

    expect(regExpAboveFloor(code, 47)).toEqual(['/a/u uses the u flag (Chromium 50)']);
    expect(regExpAboveFloor(code, 53)).toEqual([]);
    expect(regExpAboveFloor('var t = /a/y;', 47)).toEqual(['/a/y uses the y flag (Chromium 49)']);
  });

  it('names a lookbehind and the d and v flags in a literal', () => {
    const code = 'var a = /(?<=x)y/; var b = /z/d; var c = /[a]/v;';

    expect(regExpAboveFloor(code, 53)).toEqual([
      '/(?<=x)y/ uses a lookbehind (Chromium 62)',
      '/z/d uses the d flag (Chromium 90)',
      '/[a]/v uses the v flag (Chromium 112)',
    ]);
  });

  it('passes the y and s flags and a named group in a call, which core-js carries', () => {
    const code = 'RegExp("a", "y"); RegExp("a.b", "s"); new RegExp("(?<year>\\\\d+)");';

    expect(regExpAboveFloor(code, 47)).toEqual([]);
  });

  it('names a named group in a literal, which the engine has to parse itself', () => {
    expect(regExpAboveFloor('var y = /(?<year>\\d+)/;', 53)).toEqual([
      '/(?<year>\\d+)/ uses a named group (Chromium 64)',
    ]);
  });

  it('leaves alone a regex built from a variable, compiled only when its caller runs', () => {
    const code = 'var p = "\\\\p{L}"; function f() { return new RegExp(p, "u"); }';

    expect(regExpAboveFloor(code, 47)).toEqual([]);
  });

  it('leaves alone a call to something else named like a regex', () => {
    expect(regExpAboveFloor('var o = { RegExp: String }; o.RegExp("\\\\p{L}", "u");', 47)).toEqual(
      [],
    );
  });
});
