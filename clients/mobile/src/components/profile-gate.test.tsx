// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement, Fragment, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GateTile } from './profile-gate.component';

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

vi.mock('./onboarding-screen.component', () => ({
  OnboardingBox: ({ children }: { children: ReactNode }) => createElement(Fragment, null, children),
  OnboardingTitle: ({ title }: { title: string }) => title,
}));
vi.mock('./ui', () => ({ ErrorBanner: () => null }));

const { ProfileGate } = await import('./profile-gate.component');

const tile = (name: string): GateTile => ({
  key: name,
  name,
  avatarUri: null,
  onPress: vi.fn(),
});

afterEach(cleanup);

describe('the profile gate', () => {
  it('lays out every profile and both add tiles', () => {
    render(
      <ProfileGate
        tiles={[tile('Maxime'), tile('Léo'), tile('Ana')]}
        disabled={false}
        error={null}
        onAdd={vi.fn()}
        onAddKids={vi.fn()}
      />,
    );

    for (const label of ['Maxime', 'Léo', 'Ana', 'profiles.add', 'admin.addKids']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
  });

  it('opens the profile tapped', () => {
    const maxime = tile('Maxime');
    render(<ProfileGate tiles={[maxime]} disabled={false} error={null} onAdd={vi.fn()} />);

    fireEvent.click(screen.getByText('Maxime'));

    expect(maxime.onPress).toHaveBeenCalledTimes(1);
  });
});
