import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PageKromie } from './page-kromie.component';

const page = vi.hoisted(() => ({ focused: true }));

vi.mock('expo-router', () => ({ useIsFocused: () => page.focused }));

vi.mock('expo-image', () => ({ Image: () => <p>the picture</p> }));

vi.mock('./live-kromie.component', () => ({
  LiveKromie: ({ picture, paused }: { picture: ReactNode; paused: boolean }) => (
    <section>
      {paused ? 'held' : 'alive'}
      {picture}
    </section>
  ),
}));

function becomesTall(height: number) {
  act(() => {
    Object.defineProperty(document.documentElement, 'clientHeight', {
      configurable: true,
      value: height,
    });
    window.dispatchEvent(new Event('resize'));
  });
}

function open() {
  const queries = new QueryClient();
  return render(
    <QueryClientProvider client={queries}>
      <PageKromie scene="popcorn" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  page.focused = true;
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

describe('PageKromie', () => {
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

  it.each([
    { side: '240px', phone: 'upright', height: 852 },
    { side: '156px', phone: 'on its side', height: 390 },
  ])('is $side wide on a phone $phone', ({ side, height }) => {
    const { container } = open();

    becomesTall(height);

    expect(container.querySelector<HTMLElement>('[aria-hidden]')?.style.width).toBe(side);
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
