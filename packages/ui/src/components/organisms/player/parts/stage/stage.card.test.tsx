// @vitest-environment jsdom

import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '#ui/services/i18n';
import { declared } from '#ui/testing';
import { DEFAULT_SUB_APPEARANCE } from '../../lib/subtitle-appearance';
import { fakeController } from '../../player.fixture';
import type { PlayerController } from '../../types';
import { useSurfaceRadius } from '../surface-radius';
import { Stage } from './stage.component';

const idle = () => {};

function Surface() {
  const radius = useSurfaceRadius();
  return <output>{typeof radius === 'number' ? radius : 'moving'}</output>;
}

function stage(controller: PlayerController) {
  const drawn = ({ settings }: { settings: boolean }) => (
    <I18nProvider locale="en">
      <Stage
        controller={controller}
        stageSize={{ width: 1920, height: 1080 }}
        settingsShrink={settings}
        appearance={DEFAULT_SUB_APPEARANCE}
        clearance={0}
        locked={false}
        onPress={idle}
        onLongPress={idle}
      >
        <Surface />
      </Stage>
    </I18nProvider>
  );
  const view = render(drawn({ settings: false }));
  return {
    openSettings: () => view.rerender(drawn({ settings: true })),
    closeSettings: () => view.rerender(drawn({ settings: false })),
    unmount: view.unmount,
    radius: () => view.container.querySelector('output')?.textContent,
    picture: () => view.container.querySelector<HTMLElement>('#kroma-player-picture'),
    root: view.container,
  };
}

function pass(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a film on a hardware plane', () => {
  it('sends the plane to the card with the settings, and back with them', () => {
    const setPlaneRect = vi.fn();
    const { openSettings, closeSettings } = stage(
      fakeController({ surface: 'avplay', setPlaneRect }),
    );
    expect(setPlaneRect).toHaveBeenLastCalledWith(null);

    openSettings();

    const [rect] = setPlaneRect.mock.lastCall ?? [];
    expect(rect.w).toBeGreaterThan(0);
    expect(rect.w).toBeLessThan(1);
    expect(rect.h).toBeLessThan(1);

    closeSettings();

    expect(setPlaneRect).toHaveBeenLastCalledWith(null);
  });

  it('gives the plane the whole screen back when the player leaves with settings open', () => {
    const setPlaneRect = vi.fn();
    const { openSettings, unmount } = stage(fakeController({ surface: 'avplay', setPlaneRect }));
    openSettings();
    setPlaneRect.mockClear();

    unmount();

    expect(setPlaneRect.mock.calls).toEqual([[null]]);
  });

  it('puts the box of the picture where the plane is sent', () => {
    const setPlaneRect = vi.fn();
    const { openSettings, picture } = stage(fakeController({ surface: 'mpv', setPlaneRect }));

    openSettings();

    const [rect] = setPlaneRect.mock.lastCall ?? [];
    expect(parseFloat(picture()?.style.top ?? '')).toBeCloseTo(rect.y * 100, 3);
    expect(parseFloat(picture()?.style.width ?? '')).toBeCloseTo(rect.w * 100, 3);
    expect(parseFloat(picture()?.style.height ?? '')).toBeCloseTo(rect.h * 100, 3);
  });

  it('hides everything around the card, for a plane has no corners to round', () => {
    const { openSettings, root } = stage(
      fakeController({ surface: 'avplay', setPlaneRect: vi.fn() }),
    );
    const opacity = () =>
      [...root.querySelectorAll('div')]
        .filter((el) => declared(el, 'box-shadow')?.includes('100vmax'))
        .map((mask) => declared(mask, 'opacity'));
    expect(opacity()).toEqual(['0']);

    openSettings();

    expect(opacity()).toEqual(['1']);
  });
});

describe('the corners of the picture', () => {
  it('round with the card, and square again only once the picture is back', () => {
    const { openSettings, closeSettings, radius } = stage(fakeController());
    expect(radius()).toBe('0');

    openSettings();
    pass(1000);
    const onCard = radius();
    closeSettings();
    const leaving = radius();
    pass(1000);

    expect(Number(onCard)).toBeGreaterThan(0);
    expect(leaving).toBe(onCard);
    expect(radius()).toBe('0');
  });
});
