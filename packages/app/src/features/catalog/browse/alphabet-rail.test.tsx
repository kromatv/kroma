// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { declared, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type AppPlatform,
  AppPlatformContext,
  type EdgeDockProps,
} from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';
import { AlphabetRail } from './alphabet-rail.component';

const HELD = new Set(['A', 'B', 'Z']);

function Docked({ children }: Readonly<EdgeDockProps>) {
  return <View testID="dock">{children}</View>;
}

function draw(onJump: (letter: string) => void, over: Partial<AppPlatform> = {}) {
  const shell = testPlatform({ EdgeDock: Docked, ...over });
  return render(
    <I18nProvider locale="en">
      <AppPlatformContext value={shell}>
        <AlphabetRail available={HELD} onJump={onJump} />
      </AppPlatformContext>
    </I18nProvider>,
  );
}

const jumpTo = (letter: string) => screen.getByLabelText(`Jump to ${letter}`);

const rowHeight = (letter: string) => declared(jumpTo(letter), 'height');

function windowHeight(px: number) {
  Object.defineProperty(document.documentElement, 'clientHeight', {
    configurable: true,
    value: px,
  });
  window.dispatchEvent(new Event('resize'));
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document.documentElement, 'clientHeight');
  windowWidth(0);
});

describe("the catalogue's letter rail", () => {
  it('offers a jump to every letter the view holds and none to the rest', () => {
    windowWidth(1440);

    draw(vi.fn());

    expect(jumpTo('A')).toBeTruthy();
    expect(jumpTo('Z')).toBeTruthy();
    expect(screen.queryByLabelText('Jump to C')).toBeNull();
  });

  it('names itself as the way to jump to a letter', () => {
    windowWidth(1440);

    draw(vi.fn());

    expect(screen.getByRole('navigation', { name: 'Jump to a letter' })).toBeTruthy();
  });

  it("sits in the shell's dock at the screen's edge", () => {
    windowWidth(1440);

    draw(vi.fn());

    expect(screen.getByTestId('dock').textContent).toContain('A');
  });

  it('reports the letter pressed', () => {
    windowWidth(1440);
    const onJump = vi.fn();
    draw(onJump);

    fireEvent.click(jumpTo('B'));

    expect(onJump).toHaveBeenCalledWith('B');
  });

  it('answers a jump with a selection touch', () => {
    windowWidth(390);
    const feedback = vi.fn();
    draw(vi.fn(), { feedback });

    fireEvent.click(jumpTo('Z'));

    expect(feedback).toHaveBeenCalledWith('selection');
  });

  it("keeps a thumb's pitch on a compact page", () => {
    windowWidth(390);

    draw(vi.fn());

    expect(rowHeight('A')).toBe('21px');
  });

  it('grows its rows with the window on a wide page', () => {
    windowWidth(1440);
    windowHeight(1000);

    draw(vi.fn());

    expect(rowHeight('A')).toBe('30px');
  });
});
