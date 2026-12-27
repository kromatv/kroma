import { AvatarServer } from '@kromatv/app/test';
import type { User } from '@kromatv/client/accounts';
import { signedInUser } from '@kromatv/client/test';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const app = vi.hoisted((): { user: User | null } => ({ user: null }));
const setUser = vi.hoisted(() => vi.fn());
const replace = vi.hoisted(() => vi.fn());

vi.mock('expo-router', () => ({ useRouter: () => ({ replace }) }));
vi.mock('#mobile/lib/device-files', () => ({ pickPortrait: vi.fn() }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => ({ user: app.user, setUser }) }));
vi.mock('#mobile/components/onboarding-screen.component', () => ({
  OnboardingScreen: ({ children }: { children: ReactNode }) => children,
  OnboardingBox: ({ children }: { children: ReactNode }) => children,
}));

const { default: Welcome } = await import('../app/(app)/welcome');

const LEA = signedInUser({ id: 'lea', username: 'lea' });

const inputHost = createInputTestHost();

function open(user: User | null = LEA) {
  app.user = user;
  inputHost.render(
    <AvatarServer answer={() => Response.json({ user: { ...LEA, username: 'Léa' } })}>
      <I18nProvider locale="en">
        <KitProvider config={{ entry: { physicalKeyboard: true } }}>
          <Welcome />
        </KitProvider>
      </I18nProvider>
    </AvatarServer>,
  );
}

const go = () => act(async () => fireEvent.click(screen.getByRole('button', { name: 'Continue' })));

afterEach(() => {
  vi.resetAllMocks();
});

describe('the welcome of a new account on the phone', () => {
  it('opens the home screen on the name saved', async () => {
    open();

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'Léa' } });
    await go();

    await vi.waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith('/(app)/(tabs)'));
    expect(setUser).toHaveBeenCalledExactlyOnceWith({ ...LEA, username: 'Léa' });
  });

  it('is empty while nobody is signed in', () => {
    open(null);

    expect(screen.queryByRole('button')).toBeNull();
  });
});
