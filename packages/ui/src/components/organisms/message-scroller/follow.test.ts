import { describe, expect, it } from 'vitest';
import { atEnd, endOf, LIVE_EDGE, settle, type Step } from './follow';

const OPEN = { offset: 600, viewport: 400, content: 1000 };

function step(overrides: Partial<Step>): Step {
  return { seen: OPEN, extent: OPEN, following: true, held: null, autoScroll: true, ...overrides };
}

describe('the end', () => {
  it('is where the last of the content meets the bottom of the view', () => {
    expect(endOf(OPEN)).toBe(600);
  });

  it('is the top for content shorter than the view', () => {
    expect(endOf({ offset: 0, viewport: 400, content: 120 })).toBe(0);
  });

  it('is still reached a few pixels short of it', () => {
    expect(atEnd({ ...OPEN, offset: 600 - LIVE_EDGE })).toBe(true);
    expect(atEnd({ ...OPEN, offset: 600 - LIVE_EDGE - 1 })).toBe(false);
  });
});

describe('a transcript opening', () => {
  it('shows its newest row once it knows its size', () => {
    const settled = settle(
      step({
        seen: { offset: 0, viewport: 0, content: 0 },
        extent: { ...OPEN, offset: 0 },
        autoScroll: false,
      }),
    );

    expect(settled.target).toBe(600);
  });

  it('stops following once it has opened, without autoScroll', () => {
    const settled = settle(
      step({
        seen: { offset: 0, viewport: 0, content: 0 },
        extent: { ...OPEN, offset: 0 },
        autoScroll: false,
      }),
    );

    expect(settled.following).toBe(false);
  });

  it('keeps following before it knows the size of what it holds', () => {
    const settled = settle(
      step({
        seen: { offset: 0, viewport: 0, content: 0 },
        extent: { offset: 0, viewport: 400, content: 0 },
        autoScroll: false,
      }),
    );

    expect(settled.following).toBe(true);
  });
});

describe('a reply streaming in', () => {
  it('is followed to the end while the reader is there', () => {
    const settled = settle(step({ extent: { ...OPEN, content: 1080 } }));

    expect(settled.target).toBe(680);
    expect(settled.following).toBe(true);
  });

  it('moves nothing once the reader has let go', () => {
    const settled = settle(step({ extent: { ...OPEN, content: 1080 }, following: false }));

    expect(settled.target).toBeNull();
  });

  it('moves nothing when the view already shows the end', () => {
    const settled = settle(step({ seen: { ...OPEN, content: 900 }, extent: OPEN }));

    expect(settled.target).toBeNull();
  });
});

describe('the reader scrolling', () => {
  it('lets go by moving away from the end', () => {
    const settled = settle(step({ extent: { ...OPEN, offset: 300 } }));

    expect(settled.following).toBe(false);
  });

  it('keeps following while the view moves toward the end', () => {
    const settled = settle(
      step({ seen: { ...OPEN, offset: 100 }, extent: { ...OPEN, offset: 300 } }),
    );

    expect(settled.following).toBe(true);
  });

  it('takes it up again by coming back to the end', () => {
    const settled = settle(
      step({ seen: { ...OPEN, offset: 300 }, extent: OPEN, following: false }),
    );

    expect(settled.following).toBe(true);
  });

  it('never follows without autoScroll', () => {
    const settled = settle(
      step({ seen: { ...OPEN, offset: 300 }, extent: OPEN, autoScroll: false }),
    );

    expect(settled.following).toBe(false);
  });
});

describe('older rows loading above', () => {
  it('keep the rows the reader was looking at in place', () => {
    const held = { offset: 120, content: 1000 };

    const settled = settle(
      step({ extent: { ...OPEN, offset: 120, content: 1500 }, following: false, held }),
    );

    expect(settled.target).toBe(620);
    expect(settled.held).toBeNull();
  });

  it('land in the same place when the browser has already kept it', () => {
    const held = { offset: 120, content: 1000 };

    const settled = settle(
      step({ extent: { ...OPEN, offset: 620, content: 1500 }, following: false, held }),
    );

    expect(settled.target).toBeNull();
  });

  it('wait for the content to grow when the view resizes first', () => {
    const held = { offset: 120, content: 1000 };

    const settled = settle(
      step({ extent: { ...OPEN, offset: 120, viewport: 380 }, following: false, held }),
    );

    expect(settled.held).toBe(held);
  });
});
