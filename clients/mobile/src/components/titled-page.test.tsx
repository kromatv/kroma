// @vitest-environment jsdom

import { PageHeader } from '@kromatv/ui/kit';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-router', async () => ({ Stack: (await import('./stack.fixture')).stackStub }));
vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).movingStub,
);
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('@gorhom/bottom-sheet', () => ({}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const { TitledPage } = await import('./titled-page.component');
const { UnderBar } = await import('./under-bar.component');

const renderPage = (page: ComponentProps<typeof TitledPage>) =>
  render(
    <UnderBar>
      <TitledPage {...page} />
    </UnderBar>,
  );

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  act(() => {
    vi.runOnlyPendingTimers();
  });
  cleanup();
  vi.useRealTimers();
});

const users = (
  <PageHeader.Root>
    <PageHeader.Title suffix="12">Users</PageHeader.Title>
    <PageHeader.Subtitle>Who may sign in</PageHeader.Subtitle>
  </PageHeader.Root>
);

const inBar = () => within(screen.getByRole('banner')).getByText('Users');

const shown = () => inBar().parentElement?.style.opacity;

const scroll = (page: Element | null | undefined, y: number) => {
  if (page) {
    page.scrollTop = y;
    fireEvent.scroll(page);
  }
};

const invite = vi.fn();

const usersWithInvite = (
  <PageHeader.Root>
    <PageHeader.Title>Users</PageHeader.Title>
    <PageHeader.Actions>
      <PageHeader.Action icon="plus" label="Invite" onPress={invite} />
    </PageHeader.Actions>
  </PageHeader.Root>
);

describe('a page named by the header it opens on', () => {
  it('shows its name in the bar from the start, and only there', () => {
    renderPage({ title: 'bar', children: users });

    expect(shown()).toBe('1');
    expect(screen.getAllByText('Users')).toHaveLength(1);
    expect(screen.getByText('Who may sign in')).toBeTruthy();
  });

  it.each([
    [24, '0'],
    [36, '0.5'],
    [48, '1'],
    [400, '1'],
  ])('shows, %i points down, %s of a name that stands in the page', (y, share) => {
    const { container } = renderPage({ title: 'page', children: users });
    expect(shown()).toBe('0');

    scroll(container.querySelector('header')?.nextElementSibling, y);

    expect(shown()).toBe(share);
    expect(screen.getByRole('heading').textContent).toContain('Users');
  });

  it("puts the page's action in the bar that holds its name, and only there", () => {
    renderPage({ title: 'bar', children: usersWithInvite });

    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Invite' }));

    expect(invite).toHaveBeenCalledOnce();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('leaves the action in a page that keeps its name', () => {
    renderPage({ title: 'page', children: usersWithInvite });

    expect(within(screen.getByRole('banner')).queryByRole('button')).toBeNull();
    expect(screen.getByRole('button', { name: 'Invite' })).toBeTruthy();
  });
});
