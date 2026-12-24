import { describe, expect, it } from 'vitest';
import { rulesOf } from './compile.ts';
import { withEqualSides } from './equal-sides.ts';

function written(longhands: Record<string, unknown>): string[] {
  return rulesOf(longhands).map(({ css }) => withEqualSides(css).replace(/^[^{]+/, ''));
}

describe('withEqualSides', () => {
  it('writes four equal corners as one radius', () => {
    expect(written({ borderRadius: 8 })).toEqual(['{border-radius:8px;}']);
  });

  it('writes four equal sides as one colour, width or style', () => {
    expect(written({ borderColor: 'rgba(10, 10, 12, 0.4)' })).toEqual([
      '{border-color:rgba(10,10,12,0.40);}',
    ]);
    expect(written({ borderWidth: 2 })).toEqual(['{border-width:2px;}']);
    expect(written({ borderStyle: 'dashed' })).toEqual(['{border-style:dashed;}']);
  });

  it('leaves a rule that names one side, or several values, as it is', () => {
    const oneSide = '.a{border-top-color:red;}';
    const twoValues =
      '.b{border-bottom-color:red;border-left-color:red;border-right-color:red;border-top-color:blue;}';

    expect(withEqualSides(oneSide)).toBe(oneSide);
    expect(withEqualSides(twoValues)).toBe(twoValues);
  });
});
