import { render, screen } from '@testing-library/react';
import { Animated } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { DirectionContext } from '#ui/lib/language/direction';
import { mouse } from '#ui/mouse.fixture';
import { ease } from './ease';
import { type PageMotion, usePageMotion } from './page-motion.hook';

const STRIDE = 1000;
const FROM = 500;
const AT_ONCE = { ms: 0, easing: ease.out };
const GLIDING = { ms: 520, easing: ease.out };
const LEFT_AT = 1.59;

type Direction = 'ltr' | 'rtl';

type Motion = Partial<Omit<Parameters<typeof usePageMotion>[0], 'page'>>;

interface PagesProps {
  page: number;
  motion: Motion;
  seen: (at: PageMotion['at']) => void;
}

function Pages({ page, motion, seen }: Readonly<PagesProps>) {
  const { at, host, handlers } = usePageMotion({
    page,
    stride: STRIDE,
    reach: [0, 4],
    glide: AT_ONCE,
    onLetGo: () => undefined,
    ...motion,
  });
  seen(at);
  return (
    <Animated.View ref={host} {...handlers} testID="pages">
      <a href="#film">A film</a>
    </Animated.View>
  );
}

const glides = (): Motion => ({ glide: GLIDING });

function row(
  page: number,
  direction: Direction = 'ltr',
  motionOf: (shown: number) => Motion = () => ({}),
) {
  const onLetGo = vi.fn();
  const stood: number[] = [];
  const follow = (at: PageMotion['at']) => {
    at.removeAllListeners();
    at.addListener(({ value }) => stood.push(value));
  };
  const tree = (shown: number) => (
    <DirectionContext value={direction}>
      <Pages page={shown} motion={{ onLetGo, ...motionOf(shown) }} seen={follow} />
    </DirectionContext>
  );
  const { rerender } = render(tree(page));
  return {
    onLetGo,
    standsAt: () => stood.at(-1),
    show: (shown: number) => rerender(tree(shown)),
  };
}

function pull(by: number, ms = 400) {
  const link = screen.getByText('A film');
  const step = Math.sign(by) * 10;
  mouse('mousedown', link, { clientX: FROM, clientY: 0, button: 0, stamp: 1000 });
  mouse('mousemove', link, { clientX: FROM + step, clientY: 0, buttons: 1, stamp: 1010 });
  mouse('mousemove', document.body, {
    clientX: FROM + by,
    clientY: 0,
    buttons: 1,
    stamp: 1000 + ms,
  });
}

function letGo(by: number, stamp: number) {
  mouse('mouseup', document.body, { clientX: FROM + by, clientY: 0, stamp });
}

/** Has every glide that begins from here on stay where it began. */
function neverThere() {
  const underWay = { start: () => undefined, stop: () => undefined, reset: () => undefined };
  vi.spyOn(Animated, 'timing').mockReturnValue(underWay);
}

describe('a row of pages', () => {
  it('goes to the page it is given', () => {
    const { show, standsAt } = row(0);

    show(2);

    expect(standsAt()).toBe(2);
  });

  it('follows the finger', () => {
    const { standsAt } = row(1);

    pull(-300);

    expect(standsAt()).toBeCloseTo(1.3, 1);
  });

  it('turns once let go a fifth of the way', () => {
    const { onLetGo } = row(1);

    pull(-260, 4000);
    letGo(-260, 6000);

    expect(onLetGo).toHaveBeenCalledExactlyOnceWith(2);
  });

  it('turns at a flick, however short', () => {
    const { onLetGo } = row(1);

    pull(-90, 40);
    letGo(-90, 1045);

    expect(onLetGo).toHaveBeenCalledExactlyOnceWith(2);
  });

  it('goes back to the page it had hardly left when it was taken hold of', () => {
    neverThere();
    const { onLetGo, show } = row(0, 'ltr', glides);
    show(1);

    pull(-90, 4000);
    letGo(-90, 6000);

    expect(onLetGo).toHaveBeenCalledExactlyOnceWith(0);
  });

  it('goes as many pages on as it was pulled', () => {
    const { onLetGo } = row(1);

    pull(-1700, 4000);
    letGo(-1700, 6000);

    expect(onLetGo).toHaveBeenCalledExactlyOnceWith(3);
  });

  it('goes back when it was hardly pulled', () => {
    const { onLetGo, standsAt } = row(1);

    pull(-90, 4000);
    letGo(-90, 6000);

    expect(onLetGo).not.toHaveBeenCalled();
    expect(standsAt()).toBe(1);
  });

  it('is on its way to the next page before anything is drawn for it', () => {
    const timing = vi.spyOn(Animated, 'timing');
    const { onLetGo, show } = row(1, 'ltr', glides);

    pull(-260, 4000);
    letGo(-260, 6000);
    const setOut = timing.mock.calls.map(([, { toValue }]) => toValue);
    show(2);

    expect(onLetGo).toHaveBeenCalledExactlyOnceWith(2);
    expect(setOut).toEqual([2]);
    expect(timing).toHaveBeenCalledOnce();
  });

  it.each([
    ['at once', 0, LEFT_AT],
    ['half way through the glide', 260, LEFT_AT + (2 - LEFT_AT) * ease.out.native(0.5)],
    ['once it has arrived', 520, 2],
    ['long after', 5000, 2],
  ])('is taken up where it is by a finger that comes back %s', (_when, after, stood) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    neverThere();
    const { show, standsAt } = row(1, 'ltr', glides);
    pull(-600, 4000);
    letGo(-600, 6000);
    show(2);

    vi.advanceTimersByTime(after);
    pull(-100, 4000);

    expect(standsAt()).toBeCloseTo(stood + 0.09, 3);
  });

  it('follows a finger at once, without waiting for the device to say where it stands', () => {
    const { standsAt } = row(1);
    vi.spyOn(Animated.Value.prototype, 'stopAnimation').mockReturnValue(undefined);

    pull(-300);

    expect(standsAt()).toBeCloseTo(1.3, 1);
  });

  it('says when a finger takes hold of it, and when it is at rest again', () => {
    const heard: string[] = [];
    const onGrab = () => heard.push('grab');
    const onRest = () => heard.push('rest');
    row(1, 'ltr', () => ({ onGrab, onRest }));

    pull(-260, 4000);
    const underTheFinger = [...heard];
    letGo(-260, 6000);

    expect(underTheFinger).toEqual(['grab']);
    expect(heard).toEqual(['grab', 'rest']);
  });

  it('says that it is at rest to what was drawn since it set out', () => {
    const ends: Animated.EndCallback[] = [];
    const start = (end?: Animated.EndCallback) => void (end && ends.push(end));
    const underWay = { start, stop: () => undefined, reset: () => undefined };
    vi.spyOn(Animated, 'timing').mockReturnValue(underWay);
    const rested: number[] = [];
    const { show } = row(1, 'ltr', (shown) => ({ ...glides(), onRest: () => rested.push(shown) }));

    pull(-260, 4000);
    letGo(-260, 6000);
    show(2);
    ends.at(-1)?.({ finished: true });

    expect(rested).toEqual([2]);
  });

  it('gives way slowly past its first page, and stays on it', () => {
    const { onLetGo, standsAt } = row(0);

    pull(500);
    const pulled = standsAt() ?? 0;
    letGo(500, 3000);

    expect(pulled).toBeLessThan(0);
    expect(pulled).toBeGreaterThan(-0.2);
    expect(onLetGo).not.toHaveBeenCalled();
  });

  it('reads a pull the other way in a language written right to left', () => {
    const { onLetGo } = row(1, 'rtl');

    pull(260, 4000);
    letGo(260, 6000);

    expect(onLetGo).toHaveBeenCalledExactlyOnceWith(2);
  });

  it('does not follow the link it was let go over', () => {
    const follow = vi.fn((event: Event) => event.preventDefault());
    row(1);
    const link = screen.getByText('A film');
    link.addEventListener('click', follow);
    const press = (clientX: number) => {
      link.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: FROM }));
      link.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX }),
      );
    };

    press(FROM - 200);
    const afterDrag = follow.mock.calls.length;
    press(FROM);

    expect(afterDrag).toBe(0);
    expect(follow).toHaveBeenCalledOnce();
  });

  it('is not picked up as a link by the browser', () => {
    row(1);
    const drag = new Event('dragstart', { bubbles: true, cancelable: true });

    screen.getByText('A film').dispatchEvent(drag);

    expect(drag.defaultPrevented).toBe(true);
  });
});
