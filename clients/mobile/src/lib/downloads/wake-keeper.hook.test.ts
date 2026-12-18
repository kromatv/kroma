// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const downloader = vi.hoisted(() => ({ completeHandler: vi.fn(async (_id: string) => undefined) }));
vi.mock('@kesha-antonov/react-native-background-downloader', () => downloader);

import { useWakeKeeper } from './wake-keeper.hook';

describe('useWakeKeeper', () => {
  it('is handed back when its owner goes away', () => {
    const view = renderHook(() => useWakeKeeper());
    view.result.current.hold('a');

    view.unmount();

    expect(downloader.completeHandler).toHaveBeenCalledWith('a');
  });
});
