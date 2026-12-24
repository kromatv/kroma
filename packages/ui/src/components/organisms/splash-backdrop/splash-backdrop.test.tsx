// @vitest-environment jsdom

import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { layout, measuring } from '#ui/testing';
import { SplashBackdrop } from './splash-backdrop.component';

const { fetched } = vi.hoisted(() => ({ fetched: vi.fn(async (_url: string) => true) }));
vi.mock('#ui/lib/image/prefetch-image', () => ({ prefetchImage: fetched }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  fetched.mockClear();
});

const COVERS = [
  { url: '/api/images/a.webp', caption: 'Alien · 1979', eyebrow: 'Film' },
  { url: '/api/images/b.webp', caption: 'Dune · 2021', eyebrow: 'Film' },
];

describe('SplashBackdrop', () => {
  it('renders the first cover with its caption', () => {
    const { getByText, container } = render(<SplashBackdrop covers={COVERS} />);
    expect(getByText('Alien · 1979')).toBeTruthy();
    expect(getByText('Film')).toBeTruthy();
    expect(container.querySelector('img')?.src).toContain('/api/images/a.webp');
  });

  it('keeps the leaving cover under the next one while it dissolves, then lets it go', () => {
    vi.useFakeTimers();
    const { container } = render(<SplashBackdrop covers={COVERS} holdMs={10_000} />);
    const sources = () => [...container.querySelectorAll('img')].map((img) => img.src);

    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    expect(sources()).toEqual([
      expect.stringContaining('/api/images/a.webp'),
      expect.stringContaining('/api/images/b.webp'),
    ]);

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(sources()).toEqual([expect.stringContaining('/api/images/b.webp')]);
  });

  it('fetches the next cover while the current one holds, and goes round at the end', () => {
    vi.useFakeTimers();
    render(<SplashBackdrop covers={COVERS} holdMs={10_000} />);

    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    expect(fetched.mock.calls).toEqual([
      [expect.stringContaining('/api/images/b.webp')],
      [expect.stringContaining('/api/images/a.webp')],
    ]);
  });

  it('gives the artwork its drift once it knows how large the screen is', () => {
    const { container } = render(<SplashBackdrop covers={COVERS} />);
    const artwork = () => container.querySelector('img')?.parentElement?.parentElement?.className;
    const still = artwork();

    layout(measuring(container), { width: 1920, height: 1080 });
    const drifting = artwork();
    layout(measuring(container), { width: 1920, height: 1080 });

    expect(drifting).not.toBe(still);
    expect(artwork()).toBe(drifting);
  });

  it('stays on a cover that is alone and fetches nothing', () => {
    vi.useFakeTimers();
    const { container } = render(<SplashBackdrop covers={COVERS.slice(0, 1)} holdMs={10_000} />);

    act(() => {
      vi.advanceTimersByTime(30_000);
    });

    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('renders nothing without covers', () => {
    const { container } = render(<SplashBackdrop covers={[]} />);
    expect(container.firstChild).toBeNull();
  });
});
