// @vitest-environment jsdom

import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { declared, layout } from '#ui/testing';
import { NavPill, type NavPillRootProps } from './nav-pill.component';

const PREVIEW_HOLD_MS = 64;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const item = (name: string) => screen.getByLabelText(name);

function finger(target: Element, x: number) {
  const point = { identifier: 1, pageX: x, pageY: 20, clientX: x, clientY: 20, target };
  return { touches: [point], changedTouches: [point] };
}

const FRAME_MS = 16;

function touching(name: string) {
  const target = item(name);
  let now = 0;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', init: object) => {
    now += FRAME_MS;
    const event = createEvent[type](target, init);
    Object.defineProperty(event, 'timeStamp', { value: now });
    fireEvent(target, event);
  };
  return {
    land: (x: number) => send('touchStart', finger(target, x)),
    travel: (x: number) => send('touchMove', finger(target, x)),
    lift: (x: number) => send('touchEnd', { ...finger(target, x), touches: [] }),
    lose: (x: number) => send('touchCancel', { ...finger(target, x), touches: [] }),
  };
}

const lensAt = () => {
  const lens = screen.getByRole('tablist').firstElementChild;
  return lens && declared(lens, 'transform');
};

function bar(props: Partial<NavPillRootProps> = {}) {
  const onHome = vi.fn();
  const onProfile = vi.fn();
  const onPreview = vi.fn();
  const view = render(
    <NavPill.Root size="sm" labels="none" onPreview={onPreview} {...props}>
      <NavPill.Item icon="home" label="Home" active onPress={onHome} />
      <NavPill.Item icon="search" label="Search" disabled onPress={vi.fn()} />
      <NavPill.Item icon="user" label="Profile" onPress={onProfile} />
    </NavPill.Root>,
  );
  layout(item('Home'), { x: 6, y: 6, width: 44, height: 44 });
  layout(item('Profile'), { x: 94, y: 6, width: 44, height: 44 });
  return { ...view, onHome, onProfile, onPreview };
}

function slideOver(name: string, stops: readonly number[]) {
  const touch = touching(name);
  touch.land(20);
  for (const x of stops) {
    touch.travel(x);
  }
  return touch;
}

describe('a slide along the capsule', () => {
  it('goes to the item the finger lifts on', () => {
    const { onHome, onProfile, onPreview } = bar();

    slideOver('Home', [40, 116]).lift(116);

    expect(onProfile).toHaveBeenCalledTimes(1);
    expect(onHome).not.toHaveBeenCalled();
    expect(onPreview.mock.calls).toEqual([['Profile']]);
  });

  it('keeps the lens there while the screen changes, then gives it back if it did not', () => {
    const { onPreview } = bar();
    slideOver('Home', [40, 116]).lift(116);
    const held = lensAt();

    act(() => {
      vi.advanceTimersByTime(PREVIEW_HOLD_MS);
    });

    expect(held).toBe('translateX(94px)');
    expect(lensAt()).toBe('translateX(6px)');
    expect(onPreview).toHaveBeenLastCalledWith(null);
  });

  it('goes nowhere when it ends on the item it started from', () => {
    const { onHome, onProfile, onPreview } = bar();

    slideOver('Home', [40, 116, 30]).lift(30);

    expect(onHome).not.toHaveBeenCalled();
    expect(onProfile).not.toHaveBeenCalled();
    expect(onPreview.mock.calls).toEqual([['Profile'], ['Home'], [null]]);
  });

  it('goes nowhere when the touch is taken from it', () => {
    const { onProfile, onPreview } = bar();

    slideOver('Home', [40, 116]).lose(116);

    expect(onProfile).not.toHaveBeenCalled();
    expect(onPreview).toHaveBeenLastCalledWith(null);
    expect(lensAt()).toBe('translateX(6px)');
  });

  it('starts again while the last one is still settling', () => {
    const { onPreview } = bar();
    slideOver('Home', [40, 116]).lift(116);

    slideOver('Home', [40, 116]);
    act(() => {
      vi.advanceTimersByTime(PREVIEW_HOLD_MS);
    });

    expect(lensAt()).toBe('translateX(94px)');
    expect(onPreview).not.toHaveBeenCalledWith(null);
  });

  it('says nothing more once the capsule is gone', () => {
    const { onPreview, unmount } = bar();
    slideOver('Home', [40, 116]).lift(116);

    unmount();
    act(() => {
      vi.advanceTimersByTime(PREVIEW_HOLD_MS);
    });

    expect(onPreview).not.toHaveBeenCalledWith(null);
  });

  it('moves nothing on a capsule that does not slide', () => {
    const { onPreview } = bar({ slide: false });

    slideOver('Home', [40, 116]).lift(116);

    expect(onPreview).not.toHaveBeenCalled();
    expect(lensAt()).toBe('translateX(6px)');
  });

  it('previews nothing while no item is current and none has a box', () => {
    const onPreview = vi.fn();
    render(
      <NavPill.Root size="sm" onPreview={onPreview}>
        <NavPill.Item icon="home" label="Home" onPress={vi.fn()} />
      </NavPill.Root>,
    );

    slideOver('Home', [40, 116]).lift(116);

    expect(onPreview.mock.calls).toEqual([[null]]);
  });
});

const items = (names: readonly string[], onPreview = vi.fn()) => (
  <NavPill.Root size="sm" onPreview={onPreview}>
    {names.map((name) => (
      <NavPill.Item
        key={name}
        icon="home"
        label={name}
        active={name === 'Home'}
        disabled={name === 'Home'}
        onPress={vi.fn()}
      />
    ))}
  </NavPill.Root>
);

describe('a slide over items that come and go', () => {
  it('opens nothing when the item under the finger is gone by the time it lifts', () => {
    const onPreview = vi.fn();
    const { rerender } = render(items(['Home', 'Search', 'Profile'], onPreview));
    layout(item('Search'), { x: 50, y: 6, width: 44, height: 44 });
    layout(item('Profile'), { x: 94, y: 6, width: 44, height: 44 });
    const touch = slideOver('Search', [60, 116]);

    rerender(items(['Home', 'Search'], onPreview));
    touch.lift(116);
    act(() => {
      vi.advanceTimersByTime(PREVIEW_HOLD_MS);
    });

    expect(onPreview.mock.calls).toEqual([['Profile'], [null]]);
  });

  it('starts from the current item where it stands, even one no finger can land on', () => {
    render(items(['Home', 'Profile']));
    layout(item('Home'), { x: 6, y: 6, width: 44, height: 44 });

    slideOver('Profile', [40]);

    expect(lensAt()).toBe('translateX(6px)');
  });
});

function two(active: 'Home' | 'Profile' | null) {
  return (
    <NavPill.Root size="sm">
      <NavPill.Item icon="home" label="Home" active={active === 'Home'} onPress={vi.fn()} />
      <NavPill.Item icon="user" label="Profile" active={active === 'Profile'} onPress={vi.fn()} />
    </NavPill.Root>
  );
}

describe('the lens of a capsule whose current item changes', () => {
  it('travels to the new one, and fades where it stands when there is none', () => {
    const { rerender } = render(two('Home'));
    layout(item('Home'), { x: 6, y: 6, width: 44, height: 44 });
    layout(item('Profile'), { x: 94, y: 6, width: 44, height: 44 });

    rerender(two('Profile'));
    const moved = lensAt();
    rerender(two(null));

    const lens = screen.getByRole('tablist').firstElementChild;
    expect(moved).toBe('translateX(94px)');
    expect(lens && [lensAt(), declared(lens, 'opacity')]).toEqual(['translateX(94px)', '0']);
  });
});
