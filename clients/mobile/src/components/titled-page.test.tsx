// @vitest-environment jsdom

import { PageHeader } from '@kromatv/ui/kit';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-router', async () => ({ Stack: (await import('./stack.fixture')).stackStub }));
vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('@gorhom/bottom-sheet', () => ({}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const { TitledPage } = await import('./titled-page.component');

afterEach(cleanup);

const users = (
  <PageHeader.Root>
    <PageHeader.Title suffix="12">Users</PageHeader.Title>
    <PageHeader.Subtitle>Who may sign in</PageHeader.Subtitle>
  </PageHeader.Root>
);

const inBar = () => within(screen.getByRole('banner')).getByText('Users');

describe('a page named by the header it opens on', () => {
  it('shows its name in the bar from the start, and only there', () => {
    render(<TitledPage title="bar">{users}</TitledPage>);

    expect(inBar().parentElement?.style.opacity).toBe('');
    expect(screen.getAllByText('Users')).toHaveLength(1);
    expect(screen.getByText('Who may sign in')).toBeTruthy();
  });

  it('keeps a name that stands in the page out of the bar until it has scrolled away', () => {
    render(<TitledPage title="page">{users}</TitledPage>);

    expect(inBar().parentElement?.style.opacity).toBe('0');
    expect(screen.getByRole('heading').textContent).toContain('Users');
  });
});
