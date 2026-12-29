import { describe, expect, it } from 'vitest';
import { coverRect, fittedRect, parsePosition } from './cover-rect';

describe('parsePosition', () => {
  it('reads the percentage pairs the design uses', () => {
    expect(parsePosition('50% 28%')).toEqual({ x: 0.5, y: 0.28 });
    expect(parsePosition('50% 30%')).toEqual({ x: 0.5, y: 0.3 });
    expect(parsePosition('50% 50%')).toEqual({ x: 0.5, y: 0.5 });
  });

  it('accepts the CSS keywords', () => {
    expect(parsePosition('left top')).toEqual({ x: 0, y: 0 });
    expect(parsePosition('right bottom')).toEqual({ x: 1, y: 1 });
    expect(parsePosition('center center')).toEqual({ x: 0.5, y: 0.5 });
  });

  it('centres the missing axis and tolerates junk', () => {
    expect(parsePosition('25%')).toEqual({ x: 0.25, y: 0.5 });
    expect(parsePosition('')).toEqual({ x: 0.5, y: 0.5 });
    expect(parsePosition('nonsense here')).toEqual({ x: 0.5, y: 0.5 });
  });

  it('centres an axis whose percentage is not a number', () => {
    expect(parsePosition('..% 28%')).toEqual({ x: 0.5, y: 0.28 });
  });
});

describe('coverRect', () => {
  const box = { width: 1920, height: 640 };

  it('is null until both the box and the artwork are measured', () => {
    expect(coverRect(null, { width: 1920, height: 1080 }, { x: 0.5, y: 0.3 })).toBeNull();
    expect(coverRect(box, null, { x: 0.5, y: 0.3 })).toBeNull();
    expect(coverRect({ width: 0, height: 0 }, { width: 16, height: 9 }, { x: 0, y: 0 })).toBeNull();
  });

  it('scales a 16:9 backdrop to cover a letterbox hero and anchors the upper third', () => {
    // 1920x1080 art into a 1920x640 hero: no horizontal overflow, 440px vertical.
    const r = coverRect(box, { width: 1920, height: 1080 }, { x: 0.5, y: 0.3 });
    expect(r).toEqual({ left: 0, top: -132, width: 1920, height: 1080 });
    expect(r && -r.top / (r.height - box.height)).toBeCloseTo(0.3);
  });

  it('centres by default, matching object-position 50% 50%', () => {
    const r = coverRect(box, { width: 1920, height: 1080 }, { x: 0.5, y: 0.5 });
    expect(r?.top).toBe(-220);
  });

  it('leaves an exactly-fitting axis alone', () => {
    const r = coverRect(
      { width: 328, height: 184.5 },
      { width: 1280, height: 720 },
      { x: 0.5, y: 0.28 },
    );
    expect(r?.left).toBeCloseTo(0);
    expect(r?.top).toBeCloseTo(0);
  });

  it('has no rectangle for artwork whose size is not known yet', () => {
    expect(
      coverRect({ width: 200, height: 300 }, { width: 0, height: 0 }, { x: 0.5, y: 0.5 }),
    ).toBeNull();
  });

  it('overflows horizontally when the artwork is wider than the box', () => {
    const r = coverRect(
      { width: 200, height: 300 },
      { width: 1600, height: 900 },
      { x: 0.5, y: 0.5 },
    );
    expect(r?.height).toBeCloseTo(300);
    expect(r?.width).toBeCloseTo(533.33, 1);
    expect(r?.left).toBeCloseTo(-166.67, 1);
  });
});

describe('fittedRect', () => {
  const box = { width: 720, height: 200 };
  const logo = { width: 500, height: 250 };

  it('stands a whole picture in the corner it is given', () => {
    const start = fittedRect(box, logo, { fit: 'contain', position: { x: 0, y: 1 } });
    const end = fittedRect(box, logo, { fit: 'contain', position: { x: 1, y: 1 } });

    expect(start).toEqual({ left: 0, top: 0, width: 400, height: 200 });
    expect(end).toEqual({ left: 320, top: 0, width: 400, height: 200 });
  });

  it('puts the room left over a wide picture above it when it stands on the foot of its box', () => {
    const wide = { width: 1440, height: 200 };

    const at = fittedRect(box, wide, { fit: 'contain', position: { x: 0, y: 1 } });

    expect(at).toEqual({ left: 0, top: 100, width: 720, height: 100 });
  });
});
