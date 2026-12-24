// @vitest-environment jsdom

import { PageHeader } from '@kromatv/ui/kit';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-router', async () => ({ Stack: (await import('./stack.fixture')).stackStub }));
vi.mock('react-native-reanimated', async () => {
  const { ScrollView, View } = await import('react-native');
  return {
    default: { ScrollView, View },
    useAnimatedStyle: (style: () => object) => style(),
    useAnimatedScrollHandler: () => undefined,
    useSharedValue: (value: number) => ({ value, set: vi.fn() }),
  };
});
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('@gorhom/bottom-sheet', () => ({}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const { TitledPage } = await import('./titled-page.component');

afterEach(cleanup);

describe('a page that opens on a title of its own', () => {
  it('names the bar after it, and keeps that name out of sight until it has scrolled away', () => {
    render(
      <TitledPage>
        <PageHeader.Root>
          <PageHeader.Title suffix="12">Users</PageHeader.Title>
        </PageHeader.Root>
      </TitledPage>,
    );

    const name = within(screen.getByRole('banner')).getByText('Users');
    expect(name.parentElement?.style.opacity).toBe('0');
    expect(screen.getByRole('heading').textContent).toContain('Users');
  });
});
