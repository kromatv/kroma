// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { wasUsedLately, watchUse } from '#demo/lib/use';

const TEN_MINUTES = 10 * 60_000;

describe('wasUsedLately', () => {
  it.each(['keydown', 'pointermove', 'timeupdate'])('counts a %s inside the page', (sign) => {
    vi.useFakeTimers();
    vi.advanceTimersByTime(TEN_MINUTES);
    watchUse(window);

    document.body.dispatchEvent(new Event(sign));

    expect(wasUsedLately(Date.now())).toBe(true);
    expect(wasUsedLately(Date.now() + TEN_MINUTES)).toBe(false);
  });
});
