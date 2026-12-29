import { act, render } from '@testing-library/react';
import { Dimensions } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InSight } from './in-sight.component';
import { WindowZoomContext } from './window-zoom';

const TALL = 600;
const page = { scrolled: 0 };

const laidOutIn = (width: number, height: number) =>
  vi.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 1, fontScale: 1 });

const later = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

function draw(zoom = 1) {
  const told = vi.fn();
  const view = render(
    <WindowZoomContext value={zoom}>
      <InSight onChange={told} />
    </WindowZoomContext>,
  );
  later(1);
  return { told, ...view };
}

beforeEach(() => {
  page.scrolled = 0;
  vi.useFakeTimers();
  laidOutIn(400, 800);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, -page.scrolled, 400, TALL),
  );
});

describe('InSight', () => {
  it('looks at once, then twice a second as its page scrolls', () => {
    const { told } = draw();
    expect(told.mock.calls).toEqual([[true]]);
    page.scrolled = TALL / 2 + 1;

    later(498);
    expect(told).toHaveBeenCalledOnce();
    later(2);

    expect(told.mock.calls).toEqual([[true], [false]]);
  });

  it('knows a window its app is drawn larger in', () => {
    laidOutIn(200, 400);

    expect(draw(1).told).toHaveBeenLastCalledWith(false);
    expect(draw(2).told).toHaveBeenLastCalledWith(true);
  });

  it('looks no more once it is gone', () => {
    const { told, unmount } = draw();

    unmount();
    later(5000);

    expect(told).toHaveBeenCalledOnce();
  });
});
