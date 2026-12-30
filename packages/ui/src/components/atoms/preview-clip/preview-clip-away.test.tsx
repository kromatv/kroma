import { act, fireEvent, render } from '@testing-library/react';
import { Activity } from 'react';
import { AppState } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FocusScreen } from '#ui/lib/focus/focus-screen.component';
import type { ScreenMotion } from '#ui/lib/scroll/page-turns';
import { onScreen } from '#ui/testing';
import { clip, clips, FADED, Laid, opacityOf, pass, stageFilms } from './preview-clip.fixture';

let films = stageFilms();

beforeEach(() => {
  films = stageFilms();
});

const played = () => films.play.mock.contexts.at(-1);

const Page = ({ mode }: Readonly<{ mode: 'visible' | 'hidden' }>) => (
  <Activity mode={mode}>
    <Laid />
  </Activity>
);

const screenAt = (motion: ScreenMotion) =>
  onScreen(
    <FocusScreen shown motion={motion}>
      <Laid />
    </FocusScreen>,
    { remote: true },
  );

function stageSight(): (ratio: number) => void {
  const watching: { tell?: (ratio: number) => void } = {};
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(told: (seen: { intersectionRatio: number }[]) => void) {
        watching.tell = (ratio) => told([{ intersectionRatio: ratio }]);
      }
    },
  );
  return (ratio) => act(() => watching.tell?.(ratio));
}

describe('a PreviewClip that has to leave, or wait', () => {
  it('gives the still back in a fade when its clip is taken away, and its sound goes with it', () => {
    const view = render(<Laid sound />);
    pass(1000);
    const left = clip();
    fireEvent.playing(left);

    view.rerender(<Laid src={null} sound />);

    expect(opacityOf(left)).toBe('0');
    pass(FADED / 2);
    expect(left.volume).toBeCloseTo(0.5);
    pass(FADED / 2);
    expect(clips()).toHaveLength(0);
  });

  it('goes on where it was when it is given back before it has gone', () => {
    const view = render(<Laid />);
    pass(1000);
    const film = clip();
    fireEvent.playing(film);
    view.rerender(<Laid src={null} />);
    pass(FADED / 2);

    view.rerender(<Laid />);
    pass(FADED);

    expect(clip()).toBe(film);
    expect([opacityOf(film), film.volume]).toEqual(['1', 1]);
  });

  it('is looked for again after it was taken away, unless it had come to its end', () => {
    const view = render(<Laid />);
    pass(1000);
    view.rerender(<Laid src={null} />);
    pass(FADED);
    view.rerender(<Laid />);
    pass(1000);
    expect(clips()).toHaveLength(1);
    fireEvent.playing(clip());
    fireEvent.ended(clip());
    view.rerender(<Laid src={null} />);
    pass(FADED);

    view.rerender(<Laid />);
    pass(5000);

    expect(clips()).toHaveLength(0);
  });

  it('starts from the still again on a page that comes back', () => {
    const view = render(<Page mode="visible" />);
    pass(1000);
    fireEvent.playing(clip());

    view.rerender(<Page mode="hidden" />);
    pass(FADED);
    view.rerender(<Page mode="visible" />);

    expect(clips()).toHaveLength(0);
    pass(1000);
    expect(opacityOf(clip())).toBe('0');
  });

  it('looks for nothing on a page made ahead, until that page is opened', () => {
    const view = render(<Page mode="hidden" />);
    pass(5000);
    expect(clips()).toHaveLength(0);

    view.rerender(<Page mode="visible" />);
    pass(1000);

    expect(clips()).toHaveLength(1);
  });

  it('lets go of its film at once on a page that is hidden while the clip fades out', () => {
    const view = render(<Page mode="visible" />);
    pass(1000);
    fireEvent.playing(clip());
    fireEvent.ended(clip());

    view.rerender(<Page mode="hidden" />);

    expect(clips()).toHaveLength(0);
    view.rerender(<Page mode="visible" />);
    pass(5000);
    expect(clips()).toHaveLength(0);
  });

  it('waits as long as it is paused, and holds its picture when paused later', () => {
    const view = render(<Laid paused delay={200} />);
    pass(5000);
    expect(clips()).toHaveLength(0);
    view.rerender(<Laid paused={false} delay={200} />);
    pass(200);
    fireEvent.playing(clip());
    films.pause.mockClear();

    view.rerender(<Laid paused delay={200} />);

    expect(films.pause).toHaveBeenCalledOnce();
    expect(opacityOf(clip())).toBe('1');
  });

  it('plays one at a time, and gives the place back to the one before', () => {
    render(<Laid src="https://kroma.test/a.mp4" />);
    pass(1000);
    const second = render(<Laid src="https://kroma.test/b.mp4" />);
    films.pause.mockClear();

    pass(1000);

    const [first, latest] = clips();
    expect(played()).toBe(latest);
    expect(films.pause.mock.contexts).toContain(first);
    second.unmount();
    expect(played()).toBe(first);
  });

  it('stops while the app is not the one on screen', () => {
    let move: ((state: 'active' | 'background') => void) | undefined;
    vi.spyOn(AppState, 'addEventListener').mockImplementation((_, told) => {
      move = told;
      return { remove: () => {} };
    });
    render(<Laid />);
    pass(1000);
    films.pause.mockClear();
    films.play.mockClear();

    act(() => move?.('background'));
    expect([films.pause.mock.calls.length, films.play.mock.calls.length]).toEqual([1, 0]);
    act(() => move?.('active'));

    expect(films.play).toHaveBeenCalledOnce();
  });

  it('holds while its picture is scrolled out of the window', () => {
    const scroll = stageSight();
    render(<Laid />);
    pass(1000);
    films.pause.mockClear();
    films.play.mockClear();

    scroll(0.1);
    expect([films.pause.mock.calls.length, films.play.mock.calls.length]).toEqual([1, 0]);
    scroll(1);

    expect(films.play).toHaveBeenCalledOnce();
  });

  it('waits for its screen to have come in, and holds its picture as the screen goes', () => {
    const view = render(screenAt('in'));
    pass(5000);
    expect(clips()).toHaveLength(0);
    view.rerender(screenAt('still'));
    pass(1000);
    fireEvent.playing(clip());
    films.pause.mockClear();

    view.rerender(screenAt('out'));

    expect(films.pause).toHaveBeenCalledOnce();
    expect(opacityOf(clip())).toBe('1');
  });

  it('gets no film for a picture nobody has scrolled to yet', () => {
    const scroll = stageSight();
    render(<Laid />);
    scroll(0);

    pass(5000);
    expect(clips()).toHaveLength(0);
    scroll(0.5);
    pass(1000);

    expect(clips()).toHaveLength(1);
  });

  it('gives its place to the one before when it is scrolled away', () => {
    render(<Laid src="https://kroma.test/a.mp4" />);
    pass(1000);
    const scroll = stageSight();
    render(<Laid src="https://kroma.test/b.mp4" />);
    pass(1000);
    const [first, second] = clips();
    expect(played()).toBe(second);

    scroll(0);

    expect(played()).toBe(first);
  });
});
