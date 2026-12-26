// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useStageRatio } from './stage-ratio.hook';

const NODES: HTMLElement[] = [];

function stage(id: string, width: number, height: number): HTMLElement {
  const node = document.createElement('div');
  node.id = id;
  node.getBoundingClientRect = () => ({ width, height }) as DOMRect;
  document.body.append(node);
  NODES.push(node);
  return node;
}

afterEach(() => {
  for (const node of NODES.splice(0)) {
    node.remove();
  }
});

describe('useStageRatio (web)', () => {
  it('prefers the stage it can measure over the shape it was handed', () => {
    stage('stage-a', 1920, 1080);
    const { result } = renderHook(() => useStageRatio('stage-a', 1728 / 880));
    expect(result.current).toBeCloseTo(16 / 9, 6);
  });

  it('keeps the handed shape while there is no stage to read', () => {
    const { result } = renderHook(() => useStageRatio('stage-missing', 1728 / 880));
    expect(result.current).toBeCloseTo(1728 / 880, 6);
  });

  it('ignores a stage that has not been laid out yet', () => {
    stage('stage-b', 0, 0);
    const { result } = renderHook(() => useStageRatio('stage-b', 4 / 3));
    expect(result.current).toBeCloseTo(4 / 3, 6);
  });

  it('follows the stage as it is resized, and stops once the screen is gone', () => {
    const watched = { read: () => {}, observe: vi.fn(), disconnect: vi.fn() };
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = watched.observe;
        disconnect = watched.disconnect;
        constructor(read: () => void) {
          watched.read = read;
        }
      },
    );
    const node = stage('stage-c', 1600, 900);
    const { result, unmount } = renderHook(() => useStageRatio('stage-c', 1));

    node.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 500);
    act(() => watched.read());
    node.getBoundingClientRect = () => new DOMRect(0, 0, 1000.01, 500);
    act(() => watched.read());
    const resized = result.current;
    unmount();

    expect(watched.observe).toHaveBeenCalledWith(node);
    expect(resized).toBe(2);
    expect(watched.disconnect).toHaveBeenCalledTimes(1);
  });
});
