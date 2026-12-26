import { webTheme } from './web-theme.ts';

const BROWSER_THEME = webTheme();

// From a declaration the evaluator produced to the compiled leaf the build
// writes in its place: the engine's own resolver turns the vocabulary into
// longhands, the compiler turns those into classes.

import { split } from '../../src/core/normalize.ts';
import { type CompiledRule, rulesOf } from './compile.ts';
import { Unstatic } from './unstatic.ts';
import { compileSteps, STEPS, type StepLayer } from './steps.ts';

export interface CompiledLeaf {
  readonly values: Readonly<Record<string, unknown>>;
  readonly states?: Readonly<Record<string, Record<string, unknown>>>;
  readonly rules: readonly CompiledRule[];
}

const WRITTEN = new Set(['string', 'number', 'boolean', 'undefined', 'object']);

function checkSerializable(value: unknown, at: string): void {
  if (!WRITTEN.has(typeof value)) {
    throw new Unstatic(`a ${typeof value} at ${at}`);
  }
  if (typeof value === 'object') {
    for (const [key, inner] of Object.entries({ ...value })) {
      checkSerializable(inner, `${at}.${key}`);
    }
  }
}

function layer(perStep: readonly Record<string, unknown>[], at: string): StepLayer {
  checkSerializable(perStep, at);
  const { values, rules } = compileSteps(perStep);
  return { values, rules: [...rules, ...rulesOf(values)] };
}

/**
 * Compiles one declaration, or throws {@link Unstatic} for one only the
 * runtime can resolve.
 */
export function compileDeclaration(decl: object): CompiledLeaf {
  const piece = split(decl, 0, BROWSER_THEME);
  const perStep =
    piece.breakpoints === 0 ? [piece] : STEPS.map((at) => split(decl, at, BROWSER_THEME));
  const rest = layer(
    perStep.map((step) => step.rest),
    'rest',
  );
  const rules = [...rest.rules];
  const states: Record<string, Record<string, unknown>> = {};
  for (const name of piece.declared) {
    const coat = layer(
      perStep.map((step) => Object.assign({}, step.states[name])),
      `_${name}`,
    );
    rules.push(...coat.rules);
    states[name] = coat.values;
  }
  return { values: rest.values, states: piece.declared.length > 0 ? states : undefined, rules };
}
