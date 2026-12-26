import { describe, expect, it } from 'vitest';
import { ANCHOR_GAP } from './anchor';
import { type AnchorAlign, type AnchorSide, placeBeside, placeBesideUnsized } from './place-beside';

const VIEW = { width: 1024, height: 768 };
const TRIGGER = { left: 400, top: 300, width: 100, height: 40 };
const SIZE = { width: 200, height: 120 };
const POINT = { left: 300, top: 400, width: 0, height: 0 };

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

  it('hangs the popup flush against the trigger when the gap is zero', () => {
    const point = placeBeside(POINT, VIEW, {
      size: SIZE,
      side: 'bottom',
      align: 'start',
      direction: 'ltr',
      gap: 0,
    });

    expect(point).toEqual({ left: 300, top: 400 });
  });
});

function unsized(at: {
  side: AnchorSide;
  align?: 'start' | 'end';
  direction?: 'ltr' | 'rtl';
  trigger?: typeof TRIGGER;
  gap?: number;
}) {
  return placeBesideUnsized(at.trigger ?? TRIGGER, VIEW, {
    width: 200,
    maxHeight: 400,
    side: at.side,
    align: at.align ?? 'start',
    direction: at.direction ?? 'ltr',
    gap: at.gap,
  });
}

describe('placeBesideUnsized', () => {
  it('hangs the popup from the trigger edge, its height capped to what is left', () => {
    expect(unsized({ side: 'bottom' })).toEqual({
      left: 400,
      top: 340 + ANCHOR_GAP,
      width: 200,
      maxHeight: 400,
    });
  });

  it('caps the height to the room on its side', () => {
    const low = { ...TRIGGER, top: 500 };

    expect(unsized({ side: 'bottom', trigger: low }).maxHeight).toBe(768 - 540 - ANCHOR_GAP - 12);
  });

  it('runs up from its bottom edge when it opens on top, needing no height', () => {
    expect(unsized({ side: 'top' })).toEqual({
      left: 400,
      bottom: 768 - 300 + ANCHOR_GAP,
      width: 200,
      maxHeight: 300 - ANCHOR_GAP - 12,
    });
  });

  it('runs up from the trigger bottom where below has no room', () => {
    const low = { ...TRIGGER, top: 700 };

    expect(unsized({ side: 'end', trigger: low })).toMatchObject({ bottom: 768 - 740 });
  });

  it('opens beside the trigger level with its top, toward the end of the line', () => {
    expect(unsized({ side: 'end', gap: 0 })).toMatchObject({ left: 500, top: 300 });
    expect(unsized({ side: 'end', direction: 'rtl', gap: 0 })).toMatchObject({ left: 200 });
  });

  it('opens beside the trigger level with its bottom when lined up with its end', () => {
    expect(unsized({ side: 'end', align: 'end' })).toMatchObject({ bottom: 768 - 340 });
  });

  it('flips across where the end has no room', () => {
    const nearEnd = { ...TRIGGER, left: 820 };

    expect(unsized({ side: 'end', trigger: nearEnd, gap: 0 }).left).toBe(620);
  });

  it('opens at a point with a zero gap', () => {
    const below = placeBesideUnsized(POINT, VIEW, {
      width: 200,
      maxHeight: 400,
      side: 'bottom',
      align: 'start',
      direction: 'ltr',
      gap: 0,
    });

    expect(below).toMatchObject({ left: 300, top: 400 });
  });

  it.each(['top', 'bottom'] as const)(
    'hangs down from the trigger where nothing is measured, asked for its %s',
    (side) => {
      const point = placeBesideUnsized(TRIGGER, null, {
        width: 200,
        maxHeight: 400,
        side,
        align: 'start',
        direction: 'ltr',
      });

      expect(point).toEqual({ left: 400, top: 340 + ANCHOR_GAP, width: 200, maxHeight: 400 });
    },
  );
});
