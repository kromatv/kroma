import { describe, expect, it } from 'vitest';
import { holeAt } from './hole';

describe('holeAt', () => {
  it('reads the expression, its source and where it ends', () => {
    expect(holeAt('<X>{ label }</X>', 3)).toEqual({
      source: '{ label }',
      expression: 'label',
      attribute: false,
      end: 12,
    });
  });

  it('tells an attribute value from a child', () => {
    expect(holeAt('<X a={b} />', 5)?.attribute).toBe(true);
    expect(holeAt('<X a=  {b} />', 7)?.attribute).toBe(true);
    expect(holeAt('<X a="=" {...b} />', 9)?.attribute).toBe(false);
  });

  it('is nothing when the brace never closes', () => {
    expect(holeAt('<X a={b />', 5)).toBeNull();
  });
});
