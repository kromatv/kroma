import { past } from './past';

const SHUTS = { '(': ')', '{': '}' } as const;

/** The index of the bracket closing the one at `from`, ignoring anything inside
 * a string or a template, or -1 when it never closes. */
function matching(text: string, from: number, open: keyof typeof SHUTS): number {
  let depth = 0;
  for (let at = from; at < text.length; at = past(text, at)) {
    if (text[at] === open) {
      depth += 1;
    } else if (text[at] === SHUTS[open]) {
      depth -= 1;
      if (depth === 0) {
        return at;
      }
    }
  }
  return -1;
}

export { matching };
