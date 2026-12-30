import { act, fireEvent, render, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isClipHeard } from '#ui/lib/clip/clip-voice';
import { clip, clips, FADED, Laid, opacityOf, pass, stageFilms } from './preview-clip.fixture';

const LIVE = 'https://kroma.test/live.m3u8';

const readsPlaylists = (answer: CanPlayTypeResult) =>
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue(answer);

let films = stageFilms();

beforeEach(() => {
  films = stageFilms();
});

describe('PreviewClip', () => {
  it('leaves the still alone for a second, then fades in over it without a sound', () => {
    render(<Laid />);

    pass(999);
    expect(clips()).toHaveLength(0);
    pass(1);
    expect(clip().getAttribute('src')).toBe('https://kroma.test/a.mp4');
    expect([clip().muted, opacityOf(clip())]).toEqual([true, '0']);
    expect(films.play).toHaveBeenCalledOnce();
    fireEvent.playing(clip());
    expect(opacityOf(clip())).toBe('1');
  });

  it('is heard when it is given its sound, and goes quiet without starting again', () => {
    const view = render(<Laid sound />);
    pass(1000);
    expect(clip().muted).toBe(false);

    view.rerender(<Laid sound={false} />);

    expect(clip().muted).toBe(true);
    expect(films.play).toHaveBeenCalledOnce();
  });

  it('goes on without its sound where the browser refuses it, and says so', async () => {
    const onSilenced = vi.fn();
    films.play.mockRejectedValueOnce(new DOMException('press first', 'NotAllowedError'));
    render(<Laid sound onSilenced={onSilenced} />);

    await act(() => vi.advanceTimersByTimeAsync(1000));

    expect([clip().muted, films.play.mock.calls.length]).toEqual([true, 2]);
    expect(onSilenced).toHaveBeenCalledOnce();
  });

  it('goes on without its sound for a page that does not ask to be told', async () => {
    films.play.mockRejectedValueOnce(new DOMException('press first', 'NotAllowedError'));
    render(<Laid sound />);

    await act(() => vi.advanceTimersByTimeAsync(1000));

    expect([clip().muted, films.play.mock.calls.length]).toEqual([true, 2]);
  });

  it('plays in an old browser, which does not say whether it started', () => {
    films.play.mockReturnValue(undefined);
    render(<Laid />);

    pass(1000);
    fireEvent.playing(clip());

    expect(opacityOf(clip())).toBe('1');
  });

  it('keeps its sound when it was only stopped before it could start', async () => {
    const onSilenced = vi.fn();
    films.play.mockRejectedValueOnce(new DOMException('paused', 'AbortError'));
    render(<Laid sound onSilenced={onSilenced} />);

    await act(() => vi.advanceTimersByTimeAsync(1000));

    expect([clip().muted, films.play.mock.calls.length]).toEqual([false, 1]);
    expect(onSilenced).not.toHaveBeenCalled();
  });

  it('plays once, fades out at its end and lets go of the file', () => {
    const onShow = vi.fn();
    render(<Laid onShow={onShow} />);
    pass(1000);
    const ended = clip();
    fireEvent.playing(ended);

    fireEvent.ended(ended);

    expect(opacityOf(ended)).toBe('0');
    pass(FADED);
    expect(clips()).toHaveLength(0);
    expect(ended.hasAttribute('src')).toBe(false);
    expect(onShow.mock.calls).toEqual([[true], [false]]);
  });

  it('says once that it has ended, as it starts to fade out', () => {
    const onEnd = vi.fn();
    render(<Laid onEnd={onEnd} />);
    pass(1000);
    fireEvent.playing(clip());
    expect(onEnd).not.toHaveBeenCalled();

    fireEvent.ended(clip());

    expect(onEnd).toHaveBeenCalledOnce();
    pass(FADED);
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('does not come back when its film says it plays while it fades out', () => {
    render(<Laid />);
    pass(1000);
    fireEvent.playing(clip());
    fireEvent.ended(clip());

    fireEvent.playing(clip());

    expect(opacityOf(clip())).toBe('0');
  });

  it('never covers the still when the clip cannot be read', () => {
    const onShow = vi.fn();
    const onEnd = vi.fn();
    render(<Laid onShow={onShow} onEnd={onEnd} />);
    pass(1000);

    fireEvent.error(clip());

    expect(clips()).toHaveLength(0);
    expect(onShow).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
  });

  describe('with scenes to play in the place of a clip that is not there', () => {
    it('plays them once the clip cannot be read, and the still waits meanwhile', () => {
      readsPlaylists('maybe');
      const onShow = vi.fn();
      const onEnd = vi.fn();
      render(<Laid live={LIVE} onShow={onShow} onEnd={onEnd} />);
      pass(1000);

      fireEvent.error(clip());

      expect(clip().getAttribute('src')).toBe(LIVE);
      expect(opacityOf(clip())).toBe('0');
      fireEvent.playing(clip());
      expect(onShow.mock.calls).toEqual([[true]]);
      fireEvent.ended(clip());
      pass(FADED);
      expect(clips()).toHaveLength(0);
      expect(onEnd).toHaveBeenCalledOnce();
    });

    it('leaves the still alone when they cannot be read either', () => {
      readsPlaylists('maybe');
      const onShow = vi.fn();
      render(<Laid live={LIVE} onShow={onShow} />);
      pass(1000);

      fireEvent.error(clip());
      fireEvent.error(clip());

      expect(clips()).toHaveLength(0);
      expect(onShow).not.toHaveBeenCalled();
    });

    it('leaves the still alone in a browser that reads no playlist', () => {
      readsPlaylists('');
      render(<Laid live={LIVE} />);
      pass(1000);

      fireEvent.error(clip());

      expect(clips()).toHaveLength(0);
    });

    it('does not start over with them when a clip that was seen breaks off', () => {
      readsPlaylists('maybe');
      render(<Laid live={LIVE} />);
      pass(1000);
      fireEvent.playing(clip());

      fireEvent.error(clip());

      expect(clip().getAttribute('src')).toBe('https://kroma.test/a.mp4');
      pass(FADED);
      expect(clips()).toHaveLength(0);
    });
  });

  it('draws nothing without a clip, and starts again from the still for another one', () => {
    const view = render(<Laid src={null} />);
    pass(5000);
    expect(clips()).toHaveLength(0);
    view.rerender(<Laid src="https://kroma.test/a.mp4" />);
    pass(1000);
    expect(clips()).toHaveLength(1);

    view.rerender(<Laid src="https://kroma.test/b.mp4" />);

    expect(clips()).toHaveLength(0);
    pass(1000);
    expect(clip().getAttribute('src')).toBe('https://kroma.test/b.mp4');
  });

  it('fades what is laid on it with its picture', () => {
    render(
      <Laid>
        <span>veil</span>
      </Laid>,
    );
    pass(1000);

    expect(screen.getByText('veil').parentElement).toBe(clip().parentElement);
  });

  it('speaks from the moment it is awaited to its end, and not at all without its sound', () => {
    const view = render(<Laid sound={false} />);
    expect(isClipHeard()).toBe(false);

    view.rerender(<Laid sound />);

    expect(isClipHeard()).toBe(true);
    pass(1000);
    fireEvent.playing(clip());
    fireEvent.ended(clip());
    expect(isClipHeard()).toBe(false);
  });

  it('keeps the still for a reader who asked for less movement', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    render(<Laid />);

    await act(() => vi.advanceTimersByTimeAsync(5000));

    expect(clips()).toHaveLength(0);
  });

  it('says nothing to a screen reader and takes no focus', () => {
    render(<Laid />);
    pass(1000);

    expect(clip().tabIndex).toBe(-1);
    expect(screen.queryAllByRole('application')).toHaveLength(0);
    expect(clip().getAttribute('aria-hidden')).toBe('true');
  });
});
