// @vitest-environment jsdom

import { PageHeader } from '@kromatv/ui/kit';
import { cleanup, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const passThrough = ({ children }: Readonly<{ children: ReactNode }>) => children;

vi.mock('expo-router', async () => ({
  Stack: (await import('#mobile/components/stack.fixture')).stackStub,
  useLocalSearchParams: () => ({ path: ['lights'] }),
}));
vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock('@kromatv/module-sdk', () => ({
  AdminHostProvider: passThrough,
  ModuleRouteOutlet: ({ path }: Readonly<{ path: string }>) => (
    <PageHeader.Root>
      <PageHeader.Title>{`Page ${path}`}</PageHeader.Title>
    </PageHeader.Root>
  ),
  ModuleUnavailable: () => null,
}));
vi.mock('@gorhom/bottom-sheet', () => ({}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ baseUrl: 'https://media.example' }),
  useSession: () => ({ user: null }),
}));

const { default: ModulePage } = await import('./module-page-screen.component');

afterEach(cleanup);

describe("a module's page outside the console", () => {
  it('lends the title it draws to the bar over it', () => {
    render(<ModulePage />);

    expect(screen.getByRole('heading').textContent).toBe('Page lights');
    expect(within(screen.getByRole('banner')).getByText('Page lights')).toBeTruthy();
  });
});
