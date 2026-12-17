// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

async function fingerSource(options?: { pointerShowsFocus?: boolean }) {
  vi.resetModules();
  vi.doMock('./input-kind', () => ({ fingersDrive: () => true }));
  const { createInputSource } = await import('./input-source');
  return createInputSource(options);
}

afterEach(() => {
  vi.doUnmock('./input-kind');
});

describe('focus on a device a finger drives', () => {
  it('draws no ring until a key moves it', async () => {
    const source = await fingerSource();
    const stop = source.retain();

    expect(source.focusHidden()).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(source.focusHidden()).toBe(false);

    stop();
    expect(source.focusHidden()).toBe(true);
  });

  it('leaves pointer driving to the pointer, so a reveal still scrolls', async () => {
    const source = await fingerSource();

    expect(source.pointerDriving()).toBe(false);
  });

  it('draws the ring on a host that shows focus under a pointer', async () => {
    const source = await fingerSource({ pointerShowsFocus: true });

    expect(source.focusHidden()).toBe(false);
  });
});
