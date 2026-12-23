import { describe, expect, it } from 'vitest';
import { layoutFor } from '../layout';
import { regionsFor } from './regions';

const DESK = layoutFor(1440, 900);
const LAPTOP = layoutFor(1000, 700);
const PHONE = layoutFor(390, 844);
const INSPECTED = { full: false, inspectable: true };

describe('regionsFor', () => {
  it('sets both regions beside the canvas on a desk', () => {
    expect(regionsFor(DESK, INSPECTED)).toEqual({ list: 'column', inspector: 'side' });
  });

  it('docks the inspector under the canvas on a laptop', () => {
    expect(regionsFor(LAPTOP, INSPECTED)).toEqual({ list: 'column', inspector: 'below' });
  });

  it('turns the list into a drawer on a phone', () => {
    expect(regionsFor(PHONE, INSPECTED)).toEqual({ list: 'drawer', inspector: 'below' });
  });

  it('keeps the list where there is nothing to inspect', () => {
    expect(regionsFor(DESK, { full: false, inspectable: false })).toEqual({
      list: 'column',
      inspector: 'hidden',
    });
  });

  it('hides both while the canvas has the whole window', () => {
    const hidden = { list: 'hidden', inspector: 'hidden' };

    expect(regionsFor(DESK, { full: true, inspectable: true })).toEqual(hidden);
    expect(regionsFor(PHONE, { full: true, inspectable: true })).toEqual(hidden);
  });
});
