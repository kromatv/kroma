import { Unstatic } from './unstatic.ts';

const ARITHMETIC: Readonly<Record<string, (a: number, b: number) => number>> = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '/': (a, b) => a / b,
  '%': (a, b) => a % b,
  '**': (a, b) => a ** b,
};

const SIGN: Readonly<Record<string, (value: number) => number>> = {
  '-': (value) => -value,
  '+': (value) => value,
};

/** `a op b`, for arithmetic on numbers and a string joined to anything. */
export function binary(op: string, a: unknown, b: unknown): number | string {
  if (op === '+' && (typeof a === 'string' || typeof b === 'string')) {
    return String(a) + String(b);
  }
  const compute = ARITHMETIC[op];
  if (compute && typeof a === 'number' && typeof b === 'number') {
    return compute(a, b);
  }
  throw new Unstatic(`the operator ${op}`);
}

/** `op value`, for a negation and the sign of a number. */
export function unary(op: string, value: unknown): boolean | number {
  if (op === '!') {
    return !value;
  }
  const sign = SIGN[op];
  if (sign && typeof value === 'number') {
    return sign(value);
  }
  throw new Unstatic(`the operator ${op}`);
}
