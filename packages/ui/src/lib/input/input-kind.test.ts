import { describe, expect, it, vi } from 'vitest';

function screenMatching(...queries: string[]): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: queries.includes(query) }));
}

async function bleeds(): Promise<boolean> {
  vi.resetModules();
  const { scrollerBleeds } = await import('./input-kind');
  return scrollerBleeds();
}

describe('a pointer-driven scroller in the browser', () => {
  it('reaches past its row where only a mouse or a trackpad points', async () => {
    screenMatching('(any-pointer: fine)');

    expect(await bleeds()).toBe(true);
  });

  it('stays inside its row where a finger can pan it', async () => {
    screenMatching('(any-pointer: fine)', '(any-pointer: coarse)');

    expect(await bleeds()).toBe(false);
  });

  it('reaches past its row where the page cannot ask what points at it', async () => {
    vi.stubGlobal('matchMedia', undefined);

    expect(await bleeds()).toBe(true);
  });
});

describe('who drives a page in the browser', () => {
  it('is left to the pointer events of the page', async () => {
    vi.resetModules();
    const { fingersDrive } = await import('./input-kind');

    expect(fingersDrive()).toBe(false);
  });
});
