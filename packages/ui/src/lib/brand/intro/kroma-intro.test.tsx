import type { GlFilmViewProps } from '@kromatv/gl-film';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { AccessibilityInfo } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LENGTH, OPENS, RESTS } from '#ui/lib/brand/light/score';
import { layout } from '#ui/testing';
import { fakeTimers, pass } from '#ui/timers.fixture';
import { usePageShown } from './page-shown.hook';

const film = vi.hoisted((): { props: GlFilmViewProps | null } => ({ props: null }));

const phone = vi.hoisted(() => ({
  hasLaunchScreen: (): void => undefined,
  takeLaunchScreen: () =>
    new Promise<void>((resolve) => {
      phone.hasLaunchScreen = resolve;
    }),
}));

vi.mock('@kromatv/gl-film', () => ({
  takeLaunchScreen: phone.takeLaunchScreen,
  GlFilmView: (props: GlFilmViewProps) => {
    film.props = props;
    return null;
  },
}));

const { KromaIntro } = await import('./kroma-intro.component');

fakeTimers();

const NOW = 1_000_000;
const media = HTMLMediaElement.prototype;
const play = vi.fn<() => Promise<void>>();
const pause = vi.fn();
let audio: HTMLAudioElement | null = null;

beforeEach(() => {
  vi.setSystemTime(NOW);
  play.mockReset().mockResolvedValue(undefined);
  pause.mockReset();
  vi.spyOn(media, 'play').mockImplementation(play);
  vi.spyOn(media, 'pause').mockImplementation(pause);
  vi.stubGlobal('Audio', function FakeAudio(src: string) {
    audio = Object.assign(document.createElement('audio'), { src });
    return audio;
  });
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
});

function open() {
  const told = { onDone: vi.fn() };
  const { rerender } = render(<KromaIntro isAppReady={false} {...told} />);
  return { ...told, appIsReady: () => rerender(<KromaIntro isAppReady {...told} />) };
}

const loaded = () => act(() => film.props?.onReady?.());

const hearing = (second: number) =>
  act(() => {
    if (audio) {
      audio.currentTime = second;
      audio.dispatchEvent(new Event('playing'));
    }
  });

function begin() {
  const intro = open();
  loaded();
  hearing(0);
  return intro;
}

const press = (key: string) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  act(() => {
    document.body.dispatchEvent(event);
  });
  return event;
};

const turn = () =>
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });

const stageOf = () => screen.getByRole('img', { name: 'KROMA' });

const ground = () => getComputedStyle(stageOf()).backgroundColor;

function touch(): void {
  const stage = stageOf();
  fireEvent.mouseDown(stage);
  fireEvent.mouseUp(stage);
}

describe('the brand film over the app', () => {
  it('begins with its sound, from the second that is heard', () => {
    open();
    const before = play.mock.calls.length;

    loaded();
    pass(100);
    const waiting = film.props?.begun;
    hearing(0.05);
    pass(0);

    expect(before).toBe(0);
    expect(waiting).toBeNull();
    expect(film.props?.begun).toBe(Date.now() - 50);
  });

  it('lets a splash go once it covers the app, and has its film made ready after that', async () => {
    film.props = null;
    const onShown = vi.fn();
    render(<KromaIntro isAppReady={false} onShown={onShown} onDone={vi.fn()} />);

    layout(stageOf(), { width: 400, height: 800 });
    const underTheSplash = film.props;
    await act(async () => phone.hasLaunchScreen());

    expect(onShown).toHaveBeenCalledOnce();
    expect(underTheSplash).toBeNull();
    expect(film.props).toMatchObject({ begun: null });
  });

  it('lets a splash go once, however often the screen turns', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const onShown = vi.fn();
    render(<KromaIntro isAppReady={false} onShown={onShown} onDone={vi.fn()} />);
    layout(stageOf(), { width: 400, height: 800 });
    await act(async () => phone.hasLaunchScreen());

    layout(stageOf(), { width: 800, height: 400 });

    expect(onShown).toHaveBeenCalledOnce();
  });

  it('gives its film all of its time after the splash', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const onDone = vi.fn();
    render(<KromaIntro isAppReady={false} onShown={vi.fn()} onDone={onDone} />);
    layout(stageOf(), { width: 400, height: 800 });

    pass(3000);
    await act(async () => phone.hasLaunchScreen());
    pass(3900);
    const inTime = onDone.mock.calls.length;
    pass(200);

    expect(inTime).toBe(0);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('opens the app when the splash does not go', () => {
    const onDone = vi.fn();
    render(<KromaIntro isAppReady={false} onShown={vi.fn()} onDone={onDone} />);
    layout(stageOf(), { width: 400, height: 800 });

    pass(4000);

    expect(onDone).toHaveBeenCalledOnce();
  });

  it('has nothing to wait for without a splash', () => {
    film.props = null;

    render(<KromaIntro isAppReady={false} onDone={vi.fn()} />);

    expect(film.props).not.toBeNull();
  });

  it('hides the app under it until the film is on screen', () => {
    begin();

    pass(200);
    const waiting = ground();
    pass(200);

    expect(waiting).not.toBe('rgba(0, 0, 0, 0)');
    expect(ground()).toBe('rgba(0, 0, 0, 0)');
  });

  it('begins without a sound that does not come', () => {
    open();

    loaded();
    pass(400);

    expect(film.props?.begun).toBe(Date.now());
  });

  it('moves a sound that comes late to where the film is', () => {
    open();
    loaded();
    pass(1400);

    hearing(0);

    expect(audio?.currentTime).toBeCloseTo(1);
  });

  it('leaves a sound alone that is where the film is', () => {
    begin();
    pass(1000);

    hearing(1.05);

    expect(audio?.currentTime).toBe(1.05);
  });

  it('waits for the app, and may end shortly after it is ready', () => {
    const { onDone, appIsReady } = begin();
    pass(9000);
    const waiting = film.props?.mayEnd;

    appIsReady();
    pass(400);

    expect(waiting).toBe(false);
    expect(film.props?.mayEnd).toBe(true);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('opens onto an app that is still not ready after twelve seconds', () => {
    begin();

    pass(12_000);

    expect(film.props?.mayEnd).toBe(true);
  });

  it('is over once, when the film is', () => {
    const { onDone } = begin();

    act(() => film.props?.onEnd?.());
    act(() => film.props?.onEnd?.());

    expect(onDone).toHaveBeenCalledOnce();
  });

  it('is over by itself when the end of the film is not told', () => {
    const { onDone, appIsReady } = begin();
    appIsReady();

    pass(400);
    pass(LENGTH * 1000 + 1400);
    const early = onDone.mock.calls.length;
    pass(100);

    expect(early).toBe(0);
    expect(onDone).toHaveBeenCalledOnce();
  });
});

describe('a device that cannot show the brand film', () => {
  it('goes to the app at once', () => {
    const { onDone } = open();

    act(() => film.props?.onFail?.());

    expect(onDone).toHaveBeenCalledOnce();
  });

  it('goes to the app when the film takes too long to be there', () => {
    const { onDone } = open();

    pass(4000);

    expect(onDone).toHaveBeenCalledOnce();
  });

  it('goes to the app for somebody who asked for less motion', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const { onDone } = open();

    await act(async () => undefined);
    pass(0);

    expect(onDone).toHaveBeenCalledOnce();
  });

  it('waits for a page that opened behind another one, and gives up in the end', () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    const { onDone } = open();
    loaded();
    pass(1000);
    const waiting = play.mock.calls.length;

    hidden.mockReturnValue(false);
    turn();
    const shown = play.mock.calls.length;
    hidden.mockReturnValue(true);
    turn();
    pass(16_000);

    expect([waiting, shown]).toEqual([0, 1]);
    expect(onDone).toHaveBeenCalledOnce();
  });
});

const DAY_MS = 24 * 60 * 60 * 1000;

function openAgain() {
  cleanup();
  film.props = null;
  const intro = open();
  loaded();
  pass(0);
  return intro;
}

describe('the openings of a day', () => {
  it('play the whole film once, then begin where the logo stands, in silence', () => {
    begin();
    pass(0);

    openAgain();

    expect(film.props?.begun).toBe(Date.now() - RESTS * 1000);
    expect(play).toHaveBeenCalledOnce();
    expect(audio?.preload).toBe('none');
  });

  it('play the whole film again the next day', () => {
    begin();
    pass(0);
    vi.setSystemTime(NOW + DAY_MS);

    openAgain();
    const waiting = film.props?.begun;
    hearing(0);

    expect(waiting).toBeNull();
    expect(film.props?.begun).toBe(Date.now());
  });

  it('keep the whole film for the next one when it never began', () => {
    open();
    pass(0);
    press('Enter');

    openAgain();

    expect(film.props?.begun).toBeNull();
  });

  it('wait for the app at the logo', () => {
    begin();
    pass(0);
    const { appIsReady } = openAgain();
    pass(3000);
    const waiting = film.props?.mayEnd;

    appIsReady();
    pass(400);

    expect(waiting).toBe(false);
    expect(film.props?.mayEnd).toBe(true);
  });

  it('open at once onto an app that was ready before the film', () => {
    begin();
    pass(0);
    cleanup();
    const { appIsReady } = open();

    appIsReady();
    pass(400);
    const beforeTheFilm = film.props?.mayEnd;
    loaded();
    pass(0);

    expect(beforeTheFilm).toBe(true);
    expect(film.props?.begun).toBe(Date.now() - RESTS * 1000);
  });

  it('play the whole film on a device that keeps nothing', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('no storage');
      },
      setItem: () => {
        throw new Error('no storage');
      },
    });
    begin();
    pass(0);

    openAgain();

    expect(film.props?.begun).toBeNull();
  });

  it('can be asked for one by one', () => {
    render(<KromaIntro isWhole={false} isAppReady={false} onDone={vi.fn()} />);

    loaded();
    pass(0);

    expect(film.props?.begun).toBe(NOW - RESTS * 1000);
  });
});

const Page = () => (usePageShown() ? 'shown' : 'hidden');

describe('a page that a server draws', () => {
  it('counts as hidden, since nobody sees it yet', () => {
    expect(renderToString(<Page />)).toBe('hidden');
  });
});

describe('skipping the brand film', () => {
  it.each(['Enter', 'Escape', 'GoBack', 'MediaPlayPause'])('%s goes to the logo', (key) => {
    begin();
    pass(1000);

    const event = press(key);
    pass(300);

    expect(film.props?.begun).toBe(NOW + 1000 - OPENS * 1000);
    expect(event.defaultPrevented).toBe(true);
    expect(audio?.volume).toBe(0);
    expect(pause).toHaveBeenCalled();
  });

  it('keeps the other keys of the remote from the app', () => {
    begin();

    const event = press('ArrowDown');

    expect(event.defaultPrevented).toBe(true);
    expect(film.props?.begun).toBe(NOW);
  });

  it('leaves the keys that no remote has to the page', () => {
    begin();

    expect(press('a').defaultPrevented).toBe(false);
  });

  it('does nothing once the logo stands', () => {
    begin();
    pass(5000);

    press('Enter');

    expect(film.props?.begun).toBe(NOW);
  });

  it('goes to the app when the film has not begun', () => {
    const { onDone } = open();

    press('Enter');

    expect(onDone).toHaveBeenCalledOnce();
  });

  it('is what a touch does', () => {
    begin();
    pass(1000);

    touch();

    expect(film.props?.begun).toBe(NOW + 1000 - OPENS * 1000);
  });

  it.each([
    ['its file does not load', new DOMException('no file', 'NotSupportedError')],
    ['the browser gives no reason', new Error('no sound')],
  ])('is what a touch does without a sound, when %s', async (_, error) => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    play.mockRejectedValueOnce(error);
    begin();
    await act(async () => undefined);
    pass(1000);

    touch();

    expect(play).toHaveBeenCalledOnce();
    expect(film.props?.begun).toBe(NOW + 1000 - OPENS * 1000);
  });

  it('comes after the sound, in a browser that keeps it silent until a touch', async () => {
    play.mockRejectedValueOnce(new DOMException('no touch yet', 'NotAllowedError'));
    open();
    loaded();
    await act(async () => undefined);
    pass(1400);
    const begun = film.props?.begun;

    touch();
    hearing(0);
    const asked = play.mock.calls.length;
    touch();

    expect(asked).toBe(2);
    expect(audio?.currentTime).toBeCloseTo(1);
    expect(film.props?.begun).toBeLessThan(begun ?? 0);
  });
});
