import { describe, expect, it } from 'vitest';
import { STROKE_PROP as NATIVE } from './stroke-prop';
import { STROKE_PROP as WEB } from './stroke-prop.web';

describe('STROKE_PROP', () => {
  it('is strokeWidth on native, where plain `stroke` is the COLOUR', () => {
    expect(NATIVE).toBe('strokeWidth');
  });

  it('is stroke on the web, which @tabler/icons-react applies as the width', () => {
    expect(WEB).toBe('stroke');
  });

  it('differs between the halves, which is the entire reason for the split', () => {
    expect(NATIVE).not.toBe(WEB);
  });

  it('is a usable computed key either way', () => {
    for (const prop of [NATIVE, WEB]) {
      expect({ [prop]: 1.75 }).toEqual({ [prop]: 1.75 });
      expect(typeof prop).toBe('string');
    }
  });
});
