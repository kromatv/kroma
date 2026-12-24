const SIDES =
  /\{border-bottom-([a-z]+):([^;]+);border-left-\1:\2;border-right-\1:\2;border-top-\1:\2;\}$/;

const CORNERS =
  /\{border-bottom-left-radius:([^;]+);border-bottom-right-radius:\1;border-top-left-radius:\1;border-top-right-radius:\1;\}$/;

/** A rule that gives a border's four sides or corners one value, written as
 *  the CSS shorthand of the same four: what it paints, in a quarter of the text. */
export function withEqualSides(rule: string): string {
  return rule.replace(SIDES, '{border-$1:$2;}').replace(CORNERS, '{border-radius:$1;}');
}
