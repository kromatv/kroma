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

type Direction = 'ltr' | 'rtl';

function Pages({
  page,
  onLetGo,
  seen,
}: Readonly<{
  page: number;
  onLetGo: (page: number) => void;
  seen: (at: PageMotion['at']) => void;
}>) {
  const { at, host, handlers } = usePageMotion({
    page,
    stride: STRIDE,
    reach: [0, 4],
    glide: AT_ONCE,
    onLetGo,
  });
  seen(at);
  return (
    <Animated.View ref={host} {...handlers} testID="pages">
      <a href="#film">A film</a>
    </Animated.View>
  );
}

function row(page: number, direction: Direction = 'ltr') {
  const onLetGo = vi.fn();
  const stood: number[] = [];
  const follow = (at: PageMotion['at']) => {
    at.removeAllListeners();
    at.addListener(({ value }) => stood.push(value));
  };
  const tree = (shown: number) => (
    <DirectionContext value={direction}>
      <Pages page={shown} onLetGo={onLetGo} seen={follow} />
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
