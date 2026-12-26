import { describe, expect, it } from 'vitest';
import { Unstatic } from './unstatic.ts';
import { compileSteps } from './steps.ts';

describe('compileSteps', () => {
  it('passes a layer that names no breakpoint through untouched', () => {
    const base = { opacity: 0.5 };
    expect(compileSteps([base])).toEqual({ values: base, rules: [] });
  });

  it('folds a longhand stated per step into one class and one rule per further step', () => {
    const { values, rules } = compileSteps([
      { lineHeight: 20 },
      { lineHeight: 20 },
      { lineHeight: 24 },
    ]);
    expect(values.lineHeight).toMatch(/^var\(--k[\w-]+,20px\)$/);
    expect(rules).toHaveLength(2);
    expect(rules[1]?.css).toMatch(/^\[data-kroma-bp~="lg"\]\{--k[\w-]+:24px;\}$/);
  });

  it('refuses a step whose value is not a string or a number', () => {
    expect(() =>
      compileSteps([{ transform: [{ scale: 1 }] }, { transform: [{ scale: 2 }] }]),
    ).toThrow(/a transform stated per breakpoint as object/);
    expect(() => compileSteps([{ x: true }, { x: false }])).toThrow(Unstatic);
  });

  it('refuses a longhand whose compiled form is not the value written into it', () => {
    expect(() => compileSteps([{ fontFamily: 'System' }, { fontFamily: 'monospace' }])).toThrow(
      /a fontFamily stated per breakpoint/,
    );
    expect(() => compileSteps([{ position: 'relative' }, { position: 'sticky' }])).toThrow(
      /a position stated per breakpoint/,
    );
  });

  it('refuses a longhand the compiler writes as several rules, or as none', () => {
    expect(() => compileSteps([{ pointerEvents: 'auto' }, { pointerEvents: 'box-none' }])).toThrow(
      /a pointerEvents stated per breakpoint/,
    );
    expect(() => compileSteps([{ textShadowRadius: 2 }, { textShadowRadius: 4 }])).toThrow(
      /a textShadowRadius stated per breakpoint/,
    );
  });
});
