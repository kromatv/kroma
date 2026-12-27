import type { HandoffBeaconView } from '@kromatv/core';
import { Focusable } from '@kromatv/ui/kit';
import { onScreen as baseOnScreen, pressKey, wearsRing } from '@kromatv/ui/testing';
import { render, screen } from '@testing-library/react';
import { type ReactNode, useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

const LABELS = ['Back', 'First', 'Second'];

const lit = (): string[] => LABELS.filter((label) => wearsRing(screen.queryByLabelText(label)));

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

    pressKey('ArrowUp');
    expect(lit()).toEqual(['Back']);
    pressKey('ArrowDown');
    expect(lit()).toEqual(['First']);
    pressKey('ArrowDown');
    expect(lit()).toEqual(['Second']);
    pressKey('ArrowDown');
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

    pressKey('ArrowDown');
    pressKey('ArrowDown');
    expect(lit()).toEqual(['Second']);
  });
});
