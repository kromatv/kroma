import { fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInputTestHost } from '#ui/testing-input';
import { useHeldRemote } from './held-remote.hook';

const host = createInputTestHost();
const heard = vi.fn();
const page = (event: KeyboardEvent) => heard(event.key);

beforeEach(() => {
  heard.mockClear();
  document.addEventListener('keydown', page);
});

afterEach(() => {
  document.removeEventListener('keydown', page);
});

function pressAll(remote: { held: boolean }) {
  host.renderHook(() => useHeldRemote(remote));
  for (const key of ['Enter', 'ArrowDown', 'Escape', 'k']) {
    fireEvent.keyDown(document.body, { key });
  }
  return heard.mock.calls.flat();
}

describe('useHeldRemote', () => {
  it('lets no key of the remote through while it is held', () => {
    expect(pressAll({ held: true })).toEqual(['k']);
    expect(host.inputHeld()).toBe(true);
  });

  it('leaves the page alone otherwise', () => {
    expect(pressAll({ held: false })).toEqual(['Enter', 'ArrowDown', 'Escape', 'k']);
    expect(host.inputHeld()).toBe(false);
  });
});
