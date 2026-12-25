import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PopcornKromie } from './popcorn-kromie.component';

const page = vi.hoisted(() => ({ focused: true }));

vi.mock('expo-router', () => ({ useIsFocused: () => page.focused }));

vi.mock('expo-image', () => ({ Image: () => <p>the picture</p> }));

vi.mock('./live-popcorn-kromie.component', () => ({
  LivePopcornKromie: ({ picture, paused }: { picture: ReactNode; paused: boolean }) => (
    <section>
      {paused ? 'held' : 'alive'}
      {picture}
    </section>
  ),
}));

function open() {
  const queries = new QueryClient();
  return render(
    <QueryClientProvider client={queries}>
      <PopcornKromie />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  page.focused = true;
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

describe('PopcornKromie', () => {
  it('is a picture first, and comes alive once the page is drawn', async () => {
    open();
    const atFirst = screen.queryByText('alive');

    expect(screen.getByText('the picture')).toBeTruthy();
    expect(atFirst).toBeNull();
    expect(await screen.findByText('alive')).toBeTruthy();
  });

  it('holds still on a page behind another one', async () => {
    page.focused = false;

    open();

    expect(await screen.findByText('held')).toBeTruthy();
  });

  it('stays a picture for a reader who asked for less motion', async () => {
    const asked = Promise.resolve(true);
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(asked);

    open();
    await act(() => asked);
    await waitFor(() => expect(screen.getByText('the picture')).toBeTruthy());
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(screen.queryByText('alive')).toBeNull();
  });
});
