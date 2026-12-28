import { onScreen } from '@kromatv/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({ switchProfile: vi.fn() }));

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => session }));
vi.mock('#mobile/lib/build-info', () => ({ buildInfo: { version: '0.1.0' } }));
vi.mock('#mobile/components/onboarding-screen.component', () => ({
  OnboardingScreen: ({ children }: { children: ReactNode }) => children,
  OnboardingBox: ({ children }: { children: ReactNode }) => children,
  OnboardingTitle: ({ title }: { title: string }) => title,
}));

const { ClientOutdatedScreen } = await import('./client-outdated-screen.component');

it('leads an app too old for its server to another profile', () => {
  render(onScreen(<ClientOutdatedScreen server="0.2.0" />));

  fireEvent.click(screen.getByRole('button', { name: 'nav.changeProfile' }));

  expect(session.switchProfile).toHaveBeenCalledOnce();
});
