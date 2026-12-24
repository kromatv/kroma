import { describe, expect, it } from 'vitest';
import {
  BASE_RAMP,
  type FontToken,
  fonts,
  growth,
  TV_RAMP,
  type TypeSpec,
  toType,
  typeSpec,
} from './typography';
import { mobileTypeSpec } from './mobile';

describe('toType', () => {
  it('resolves a named family and derives the line height from the ratio', () => {
    expect(
      toType({ note: { family: 'display', weight: '700', size: 20, ratio: 1.05 } }, fonts),
    ).toEqual({
      note: { fontFamily: fonts.display, fontWeight: '700', fontSize: 20, lineHeight: 21 },
    });
  });

  it('keeps a family name no set answers to, so a theme can name a system font', () => {
    expect(
      toType(
        { note: { family: 'Courier New' as FontToken, weight: '400', size: 12, ratio: 1.5 } },
        fonts,
      ),
    ).toEqual({
      note: { fontFamily: 'Courier New', fontWeight: '400', fontSize: 12, lineHeight: 18 },
    });
  });
});

const ramp = TV_RAMP.map((role) => [role, typeSpec[role] as TypeSpec] as const);

const base = BASE_RAMP.map((role) => [role, typeSpec[role] as TypeSpec] as const);

const BASE_RAMP_SPECS: Readonly<Record<string, TypeSpec>> = Object.fromEntries(base);

// The widest jump the ramp allows between two neighbouring sizes. A screen that
// has to leap further than this reaches for a hand-set number instead, which is
// the drift a ramp exists to stop.
const MAX_STEP = 1.45;

// The smallest size Apple allows on tvOS, in points, which are the pixels of
// the 1920 px the TV app is drawn at (Human Interface Guidelines, Typography).
const SMALLEST_ON_A_TELEVISION = 23;

describe('the 10-foot ramp', () => {
  it('sets nothing smaller than what is read across a room', () => {
    for (const [role, spec] of ramp) {
      expect(spec.size, role).toBeGreaterThanOrEqual(SMALLEST_ON_A_TELEVISION);
    }
  });

  it('runs largest to smallest', () => {
    const sizes = ramp.map(([, spec]) => spec.size);
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
  });

  it('names every 10-foot role exactly once', () => {
    const tv = Object.keys(typeSpec).filter((role) => role.endsWith('Tv'));
    expect([...TV_RAMP].sort()).toEqual(tv.sort());
  });

  it('leaves no hole a call site would have to fill by hand', () => {
    const sizes = [...new Set(ramp.map(([, spec]) => spec.size))];
    const jumps = sizes.slice(1).map((size, i) => (sizes[i] as number) / size);
    for (const jump of jumps) {
      expect(jump).toBeLessThanOrEqual(MAX_STEP);
    }
  });

  it('pairs every step with its own leading', () => {
    for (const [role, spec] of ramp) {
      expect(spec.ratio, role).toBeGreaterThan(0);
      expect(toType({ [role]: spec }, fonts)[role]?.lineHeight, role).toBeGreaterThan(0);
    }
  });

  it('gives no two steps the same face, size and weight', () => {
    const seen = ramp.map(([, s]) => `${s.family}/${s.size}/${s.weight}`);
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('keeps a face on one side of the ladder: display above, ui below', () => {
    const faces = ramp.map(([, spec]) => spec.family);
    expect(faces.indexOf('ui')).toBeGreaterThan(faces.lastIndexOf('display'));
  });
});

describe('the base ramp', () => {
  it('runs largest to smallest', () => {
    const sizes = base.map(([, spec]) => spec.size);
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
  });

  it('names every base role exactly once', () => {
    const roles = Object.keys(typeSpec).filter((role) => !role.endsWith('Tv'));
    expect([...BASE_RAMP].sort()).toEqual(roles.sort());
  });

  it('leaves no hole under the poster size a call site would have to fill by hand', () => {
    const sizes = [...new Set(base.map(([, spec]) => spec.size))].filter(
      (size) => size < typeSpec.hero.size,
    );
    const jumps = sizes.slice(1).map((size, i) => (sizes[i] as number) / size);
    for (const jump of jumps) {
      expect(jump).toBeLessThanOrEqual(MAX_STEP);
    }
  });

  it('pairs every step with its own leading', () => {
    for (const [role, spec] of base) {
      expect(spec.ratio, role).toBeGreaterThan(0);
      expect(toType({ [role]: spec }, fonts)[role]?.lineHeight, role).toBeGreaterThan(0);
    }
  });

  it('gives no two steps the same face, size and weight', () => {
    const seen = base.map(([, s]) => `${s.family}/${s.size}/${s.weight}`);
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('keeps a face on one side of the ladder: display above, ui below', () => {
    const faces = base.map(([, spec]) => spec.family);
    expect(faces.indexOf('ui')).toBeGreaterThan(faces.lastIndexOf('display'));
  });
});

const ACCENTED_CAPITAL = { display: 1.229, ui: 1.216 } as const;

describe('the leading of a role', () => {
  it('keeps the accent of a capital, which iOS and tvOS cut at the top of the line', () => {
    const words = [...base, ...ramp].filter(([role]) => role !== 'hero' && role !== 'codeTv');

    for (const [role, spec] of [...words, ...Object.entries(mobileTypeSpec)]) {
      const face = spec.family === 'display' ? 'display' : 'ui';
      expect(spec.ratio, role).toBeGreaterThanOrEqual(ACCENTED_CAPITAL[face]);
    }
  });
});

const LARGE_TITLE_AT_AX5 = 60;

const display = (specs: Readonly<Record<string, TypeSpec>>) =>
  Object.entries(specs).filter(([, spec]) => spec.family === 'display');

describe('growth under the system text size', () => {
  it('is stated on every role of every ramp', () => {
    for (const [role, spec] of Object.entries({ ...typeSpec, ...mobileTypeSpec })) {
      expect(spec.grow, role).toBeGreaterThanOrEqual(growth.none);
    }
  });

  it('lets body text grow furthest, headings less and eyebrows least', () => {
    expect(typeSpec.body.grow).toBeGreaterThan(typeSpec.title.grow);
    expect(typeSpec.title.grow).toBeGreaterThan(typeSpec.overline.grow);
    expect(mobileTypeSpec.body.grow).toBeGreaterThan(mobileTypeSpec.display.grow);
    expect(mobileTypeSpec.display.grow).toBeGreaterThan(mobileTypeSpec.small.grow);
  });

  it('grows no heading past Large Title at AX5 unless it starts there', () => {
    for (const [role, spec] of [...display(BASE_RAMP_SPECS), ...display(mobileTypeSpec)]) {
      expect(spec.size * (spec.grow ?? growth.body), role).toBeLessThanOrEqual(
        Math.max(spec.size, LARGE_TITLE_AT_AX5),
      );
    }
  });

  it('holds the 10-foot ramp, set on a fixed stage, to the standard sizes', () => {
    for (const [role, spec] of ramp) {
      expect(spec.grow, role).toBe(growth.standard);
    }
  });
});
