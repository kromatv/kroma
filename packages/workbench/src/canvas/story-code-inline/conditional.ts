import { NAME } from './head';
import { past } from './past';

interface Conditional {
  name: string;
  whenTrue: string;
  whenFalse: string;
}

// Scanned, not matched: a pattern would backtrack on everything that is no conditional.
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
