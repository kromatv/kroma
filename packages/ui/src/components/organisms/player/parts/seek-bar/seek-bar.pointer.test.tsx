import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { layout, measuring, onScreen } from '#ui/testing';
import { handOn } from '../track-hand.fixture';
import { SeekBar, type SeekBarProps } from './seek-bar.component';

const WIDTH = 1000;
const CHAPTERS: SeekBarProps['chapters'] = [
  { startMs: 0, endMs: 30_000, title: 'Opening', kind: 'intro' },
  { startMs: 30_000, endMs: 100_000, title: 'The heist', kind: 'chapter' },
];

function bar(over: Partial<SeekBarProps> = {}) {
  const props: SeekBarProps = {
    cur: 10,
    dur: 100,
    bufEnd: null,
    seekPreview: null,
    chapters: [],
    tileAt: () => null,
    elapsed: '0:10',
    total: '1:40',
    endsAt: '',
    labels: 'none',
    onScrub: vi.fn(),
    onScrubCommit: vi.fn(),
    onActivate: vi.fn(),
    onNudge: vi.fn(),
    onFocus: vi.fn(),
    onBlur: vi.fn(),
    ...over,
  };
  const view = render(onScreen(<SeekBar {...props} />));
  const track = measuring(view.container);
  const surface = track.parentElement ?? track;
  return { ...view, props, track, surface, hand: handOn(surface) };
}

function laidOut(over: Partial<SeekBarProps> = {}) {
  const shown = bar(over);
  layout(shown.track, { width: WIDTH });
  return shown;
}

const selectable = () => document.documentElement.style.userSelect !== 'none';

describe('a drag along the seek bar', () => {
  it('previews the moment under the finger as it lands and as it moves', () => {
    const { hand, props } = laidOut();

    hand.press(250);
    hand.move(600);

    expect(props.onScrub).toHaveBeenNthCalledWith(1, 25);
    expect(props.onScrub).toHaveBeenLastCalledWith(60);
    expect(screen.getByText('1:00')).toBeTruthy();
    expect(props.onScrubCommit).not.toHaveBeenCalled();
  });

  it('commits once as the finger lifts, and takes the preview away', () => {
    const { hand, props } = laidOut();
    hand.press(250);

    hand.lift(250);

    expect(props.onScrubCommit).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('0:25')).toBeNull();
  });

  it('leaves the film playing when it was only a click', () => {
    const { surface, hand, props } = laidOut();

    hand.press(250);
    hand.lift(250);
    fireEvent.click(surface);

    expect(props.onScrubCommit).toHaveBeenCalledTimes(1);
    expect(props.onActivate).not.toHaveBeenCalled();
  });

  it('stops at either end of the film', () => {
    const { hand, props } = laidOut();
    hand.press(500);

    hand.move(WIDTH * 3);
    hand.move(-400);

    expect(props.onScrub).toHaveBeenNthCalledWith(2, 100);
    expect(props.onScrub).toHaveBeenLastCalledWith(0);
  });

  it('commits nothing when the system takes the gesture over', () => {
    const { hand, props } = laidOut();
    hand.press(250);

    hand.interrupt();
    hand.move(700);

    expect(props.onScrubCommit).not.toHaveBeenCalled();
    expect(props.onScrub).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('0:25')).toBeNull();
    expect(selectable()).toBe(true);
  });

  it('does nothing on a track that has no width yet', () => {
    const { hand, props } = bar();

    hand.press(250);
    hand.move(600);
    hand.lift(600);

    expect(props.onScrub).not.toHaveBeenCalled();
    expect(props.onScrubCommit).not.toHaveBeenCalled();
  });

  it('does nothing while the length of the film is unknown', () => {
    const { hand, props } = laidOut({ dur: 0 });

    hand.press(250);
    hand.lift(250);

    expect(props.onScrub).not.toHaveBeenCalled();
    expect(props.onScrubCommit).not.toHaveBeenCalled();
  });

  it('keeps the page from selecting text until the finger lifts', () => {
    const { hand } = laidOut();

    hand.press(250);
    const during = selectable();
    hand.lift(250);

    expect(during).toBe(false);
    expect(selectable()).toBe(true);
  });

  it('gives text selection back when the bar goes away under the finger', () => {
    const { hand, unmount } = laidOut();
    hand.press(250);

    unmount();

    expect(selectable()).toBe(true);
  });
});

describe('a cursor over the seek bar', () => {
  it('names the chapter and the time it points at', () => {
    const { surface } = laidOut({ chapters: CHAPTERS });

    fireEvent.pointerMove(surface, { clientX: 800 });

    expect(screen.getByText('The heist')).toBeTruthy();
    expect(screen.getByText('1:19')).toBeTruthy();
  });

  it('takes the preview away as it leaves', () => {
    const { surface } = laidOut({ chapters: CHAPTERS });
    fireEvent.pointerMove(surface, { clientX: 800 });

    fireEvent.pointerLeave(surface);

    expect(screen.queryByText('The heist')).toBeNull();
  });

  it('leaves nothing over a bar that holds the focus once it has left', () => {
    const { surface } = laidOut();
    act(() => screen.getByRole('slider').focus());
    fireEvent.mouseMove(surface);
    fireEvent.pointerMove(surface, { clientX: 800 });

    fireEvent.pointerLeave(surface);

    expect(screen.queryByText('0:10')).toBeNull();
  });

  it('tells where it points, and that it left', () => {
    const onAim = vi.fn();
    const { surface } = laidOut({ onAim });

    fireEvent.pointerMove(surface, { clientX: 800 });
    fireEvent.pointerLeave(surface);

    expect(onAim.mock.calls).toEqual([[80], [null]]);
  });

  it('leaves the preview to the finger during a drag', () => {
    const { surface, hand } = laidOut();
    hand.press(250);

    fireEvent.pointerMove(surface, { clientX: 800 });
    fireEvent.pointerLeave(surface);

    expect(screen.getByText('0:25')).toBeTruthy();
  });

  it('is read from where the track stands on the page once it comes in', () => {
    vi.useFakeTimers();
    const { surface, track } = laidOut();
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(new DOMRect(200, 0, WIDTH / 2, 6));

    fireEvent.pointerEnter(surface);
    act(() => {
      vi.runAllTimers();
    });
    fireEvent.pointerMove(surface, { clientX: 450 });

    expect(screen.getByText('0:50')).toBeTruthy();
  });

  it('shows the storyboard frame of the moment it points at', () => {
    const tileAt = vi.fn(() => null);
    const { surface } = laidOut({ tileAt });

    fireEvent.pointerMove(surface, { clientX: 400 });

    expect(tileAt).toHaveBeenLastCalledWith(40);
  });
});
