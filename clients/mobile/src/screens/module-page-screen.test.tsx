import { PageHeader } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

const passThrough = ({ children }: Readonly<{ children: ReactNode }>) => children;

vi.mock('expo-router', async () => ({
  Stack: (await import('#mobile/components/stack.fixture')).stackStub,
  useLocalSearchParams: () => ({ path: ['lights'] }),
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
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ baseUrl: 'https://media.example' }),
  useSession: () => ({ user: null }),
}));

const { default: ModulePage } = await import('./module-page-screen.component');
const { UnderBar } = await import('#mobile/components/under-bar.component');

const page = (
  <UnderBar>
    <ModulePage />
  </UnderBar>
);

const barName = () => within(screen.getByRole('banner')).getByText('Page lights');

describe("a module's page outside the console", () => {
  it('has its title in the bar on a phone', () => {
    windowWidth(390);

    render(page);

    expect(screen.getByRole('heading')).toBe(barName());
  });

  it('lends the bar the title it draws where there is room', () => {
    windowWidth(1024);

    render(page);

    expect(barName().parentElement?.style.opacity).toBe('0');
    expect(screen.getByRole('heading').textContent).toBe('Page lights');
  });
});
