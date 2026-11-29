import { describe, expect, it } from 'vitest';
import { ANCHOR_GAP } from './anchor';
import { type AnchorAlign, type AnchorSide, placeBeside } from './place-beside';

const VIEW = { width: 1024, height: 768 };
const TRIGGER = { left: 400, top: 300, width: 100, height: 40 };
const SIZE = { width: 200, height: 120 };

function beside(at: {
  side: AnchorSide;
  align?: AnchorAlign;
  direction?: 'ltr' | 'rtl';
  trigger?: typeof TRIGGER;
}) {
  return placeBeside(at.trigger ?? TRIGGER, VIEW, {
    size: SIZE,
    side: at.side,
    align: at.align ?? 'center',
    direction: at.direction ?? 'ltr',
  });
}

describe('placeBeside', () => {
  it('hangs the popup under the trigger, centred on it', () => {
    expect(beside({ side: 'bottom' })).toEqual({ left: 350, top: 340 + ANCHOR_GAP });
  });

  it('sits the popup over the trigger, its bottom edge one gap above', () => {
    expect(beside({ side: 'top' }).top).toBe(300 - ANCHOR_GAP - 120);
  });

  it('lines the popup up with the start or the end of the trigger', () => {
    const start = beside({ side: 'bottom', align: 'start' });
    const end = beside({ side: 'bottom', align: 'end' });

    expect([start.left, end.left]).toEqual([400, 300]);
  });

  it('reads start and end the other way round in a right-to-left language', () => {
    const start = beside({ side: 'bottom', align: 'start', direction: 'rtl' });
    const before = beside({ side: 'start', direction: 'rtl' });

    expect(start.left).toBe(300);
    expect(before.left).toBe(500 + ANCHOR_GAP);
  });

  it('puts the popup before or after the trigger, centred on its height', () => {
    const before = beside({ side: 'start' });
    const after = beside({ side: 'end', align: 'start' });

    expect(before).toEqual({ left: 400 - ANCHOR_GAP - 200, top: 260 });
    expect(after).toEqual({ left: 500 + ANCHOR_GAP, top: 300 });
  });

  it('flips to the other side when its own has no room', () => {
    const atTop = { ...TRIGGER, top: 20 };

    const point = beside({ side: 'top', trigger: atTop });

    expect(point.top).toBe(60 + ANCHOR_GAP);
  });

  it('keeps the popup inside the viewport', () => {
    const nearEnd = { ...TRIGGER, left: 960, width: 50 };

    const point = beside({ side: 'bottom', trigger: nearEnd });

    expect(point.left).toBe(1024 - 200 - 12);
  });

  it('places against the trigger without clamping where nothing is measured', () => {
    const point = placeBeside({ ...TRIGGER, left: 0 }, null, {
      size: SIZE,
      side: 'start',
      align: 'end',
      direction: 'ltr',
    });

    expect(point).toEqual({ left: -ANCHOR_GAP - 200, top: 220 });
  });
});
