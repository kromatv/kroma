// @vitest-environment jsdom

import { Text } from '@kromatv/ui/kit';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const passThrough = ({ children }: Readonly<{ children: ReactNode }>) => children;

vi.mock('expo-router', () => ({
  useRouter: () => ({ back: vi.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({ path: ['lights'] }),
}));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock('@kromatv/module-sdk', () => ({
  AdminHostProvider: passThrough,
  ModuleRouteOutlet: ({ path }: Readonly<{ path: string }>) => <Text>{`Page ${path}`}</Text>,
  ModuleUnavailable: () => null,
}));
vi.mock('#mobile/components/ui', () => ({ Screen: passThrough }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ baseUrl: 'https://media.example' }),
  useSession: () => ({ user: null }),
}));

const { default: ModulePage } = await import('./module-page-screen.component');

afterEach(cleanup);

describe("a module's page outside the console", () => {
  it('keeps the title the page draws as the only words, under the way back', () => {
    render(<ModulePage />);

    expect(document.body.textContent).toBe('Page lights');
    expect(screen.getByRole('button', { name: 'common.back' })).toBeTruthy();
  });
});
