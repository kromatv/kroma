// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-router', async () => ({ Stack: (await import('./stack.fixture')).stackStub }));
vi.mock('react-native-safe-area-context', () => ({}));
vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);

const { PageHeader } = await import('./page-header.component');

afterEach(cleanup);

describe('what a page says to the bar over it', () => {
  it('names the page, with its action beside the name', () => {
    const sort = vi.fn();
    render(
      <PageHeader title="Genres" action={{ icon: 'arrows-sort', label: 'Sort', onPress: sort }} />,
    );

    const bar = within(screen.getByRole('banner'));
    fireEvent.click(bar.getByRole('button', { name: 'Sort' }));

    expect(bar.getByText('Genres')).toBeTruthy();
    expect(sort).toHaveBeenCalledOnce();
  });

  it('leaves the bar empty for a page that has no name yet', () => {
    render(<PageHeader />);

    expect(screen.getByRole('banner').textContent).toBe('');
  });
});
