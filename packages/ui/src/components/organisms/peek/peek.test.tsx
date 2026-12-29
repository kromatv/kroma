import { act, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { press } from '#ui/remote-keys.fixture';
import { wearsRing } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { fakeTimers, pass } from '#ui/timers.fixture';
import { FilmPeek, PeekDemo } from './peek.fixtures';

const { clearPressGuard, render } = createInputTestHost();

fakeTimers();

afterEach(() => {
  clearPressGuard();
});

const peek = () => screen.queryByRole('dialog', { name: 'The Lighthouse' });

const styleAround = (node: HTMLElement | null | undefined, name: 'transform' | 'opacity') => {
  let at = node ?? null;
  while (at?.style[name] === '') {
    at = at.parentElement;
  }
  return at?.style[name] ?? '';
};

const words = () => screen.getByText('The Lighthouse');
const pictureAt = () => styleAround(peek()?.querySelector('img'), 'transform');

describe('a peek', () => {
  it('names itself, and puts the focus on its first control', () => {
    render(<FilmPeek open onClose={() => {}} />);
    pass(100);

    expect(peek()).not.toBeNull();
    expect(wearsRing(screen.getByRole('button', { name: 'Play' }))).toBe(true);
  });

  it('comes up once it has been painted, and leaves before it is taken down', () => {
    const onClose = vi.fn();
    const view = render(<FilmPeek open onClose={onClose} />);
    const first = styleAround(words(), 'opacity');
    pass(100);
    const up = styleAround(words(), 'opacity');

    view.rerender(<FilmPeek open={false} onClose={onClose} />);
    const leaving = styleAround(words(), 'opacity');
    pass(1000);

    expect([first, up, leaving]).toEqual(['0', '1', '0']);
    expect(peek()).toBeNull();
  });

  it('closes on Back', () => {
    const onClose = vi.fn();
    render(<FilmPeek open onClose={onClose} />);
    pass(100);

    press('Escape');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('sends the picture out of the control it was opened from', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(300, 200, 110, 165),
    );
    render(
      <FocusScope>
        <PeekDemo />
      </FocusScope>,
    );
    pass(20);
    press('ArrowDown');

    press('Enter');
    const leaving = pictureAt();
    pass(1000);

    expect(leaving).not.toBe('');
    expect(pictureAt()).not.toBe(leaving);
  });

  it('only fades for a reader who asked for less movement', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const view = render(<FilmPeek open={false} onClose={() => {}} />);
    await act(() => vi.advanceTimersByTimeAsync(100));

    view.rerender(<FilmPeek open onClose={() => {}} />);

    expect(styleAround(words(), 'transform')).toContain('translateY(0px)');
  });
});
