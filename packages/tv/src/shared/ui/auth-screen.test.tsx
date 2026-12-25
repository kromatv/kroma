// @vitest-environment jsdom
import type { HandoffBeaconView } from '@kromatv/core';
import { Focusable } from '@kromatv/ui/kit';
import { onScreen as baseOnScreen, wearsRing } from '@kromatv/ui/testing';
import { act, cleanup, render, screen } from '@testing-library/react';
import { type ReactNode, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TvNavProvider, useNav } from '#tv/shared/navigation/router';
import { AuthScreen } from '#tv/shared/ui/auth-screen.component';

const onScreen = (ui: Parameters<typeof baseOnScreen>[0]) => baseOnScreen(ui, { remote: true });

const beacon = vi.hoisted(() => ({ current: null as { name: string; check: string } | null }));
vi.mock('#tv/shared/providers/handoff-beacon', () => ({
  useHandoffBeacon: (): HandoffBeaconView | null => beacon.current,
}));

beforeEach(() => {
  beacon.current = null;
});
afterEach(cleanup);

const LABELS = ['Back', 'First', 'Second'];

const lit = (): string[] => LABELS.filter((label) => wearsRing(screen.queryByLabelText(label)));

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

function Deep({ children }: Readonly<{ children: ReactNode }>) {
  const nav = useNav();
  useEffect(() => {
    if (!nav.canGoBack) {
      nav.go('deviceSettings');
    }
  }, [nav]);
  return nav.canGoBack ? children : null;
}

function mount() {
  render(
    onScreen(
      <TvNavProvider screens={{} as never}>
        <Deep>
          <AuthScreen>
            <Focusable label="First" autoFocus />
            <Focusable label="Second" />
          </AuthScreen>
        </Deep>
      </TvNavProvider>,
    ),
  );
}

describe('AuthScreen', () => {
  it('puts Back one Up press above the content, not below all of it', () => {
    mount();
    expect(lit()).toEqual(['First']);

    press('ArrowUp');
    expect(lit()).toEqual(['Back']);
    press('ArrowDown');
    expect(lit()).toEqual(['First']);
    press('ArrowDown');
    expect(lit()).toEqual(['Second']);
    press('ArrowDown');
    expect(lit()).toEqual(['Second']);
  });

  it('prints the check string beside the name a phone lists this TV under', () => {
    beacon.current = { name: 'Salon', check: 'K7QM' };
    mount();

    expect(screen.getByText('On your phone this TV is listed as Salon')).toBeTruthy();
    expect(screen.getByText('Code K7QM')).toBeTruthy();
  });

  it('says nothing about a beacon while this TV is not waiting under one', () => {
    mount();
    expect(screen.queryByText(/Code/)).toBeNull();
  });

  it('never makes the beacon a stop of its own: it is read, not pressed', () => {
    beacon.current = { name: 'Salon', check: 'K7QM' };
    mount();

    press('ArrowDown');
    press('ArrowDown');
    expect(lit()).toEqual(['Second']);
  });
});
