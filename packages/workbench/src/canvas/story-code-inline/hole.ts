import { matching } from './matching';

interface Hole {
  source: string;
  expression: string;
  attribute: boolean;
  end: number;
}

const ATTRIBUTE_START = /= *$/;

/** The `{...}` opening at `open`, or null when it never closes. */
function holeAt(text: string, open: number): Hole | null {
  const close = matching(text, open, '{');
  if (close < 0) {
    return null;
  }
  return {
    source: text.slice(open, close + 1),
    expression: text.slice(open + 1, close).trim(),
    attribute: ATTRIBUTE_START.test(text.slice(0, open)),
    end: close + 1,
  };
}

export type { Hole };
export { holeAt };
