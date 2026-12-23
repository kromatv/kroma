import { NAME } from './head';
import { past } from './past';

interface Conditional {
  name: string;
  whenTrue: string;
  whenFalse: string;
}

// `name ? a : b`, found by scanning rather than by a pattern: two greedy runs
// either side of a colon backtrack quadratically over anything that is not one.
function conditional(inner: string): Conditional | null {
  const ask = inner.indexOf('?');
  if (ask < 0) {
    return null;
  }
  const name = inner.slice(0, ask).trim();
  if (!NAME.test(name)) {
    return null;
  }
  const colon = answering(inner, ask + 1);
  if (colon < 0) {
    return null;
  }
  return { name, whenTrue: inner.slice(ask + 1, colon), whenFalse: inner.slice(colon + 1) };
}

const NESTING = new Map([
  ['(', 1],
  ['{', 1],
  ['[', 1],
  ['?', 1],
  [')', -1],
  ['}', -1],
  [']', -1],
  [':', -1],
]);

// The colon belonging to the question mark this started from: the first one
// outside every bracket, string and nested conditional.
function answering(text: string, from: number): number {
  let depth = 0;
  for (let at = from; at < text.length; at = past(text, at)) {
    const char = text.charAt(at);
    if (char === ':' && depth === 0) {
      return at;
    }
    depth += NESTING.get(char) ?? 0;
  }
  return -1;
}

export { conditional };
