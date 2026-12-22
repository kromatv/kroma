// @vitest-environment jsdom

import { moduleHost } from '@kromatv/module-sdk/testing';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useManualGrab } from './use-manual-grab.hook';

describe('a manual add', () => {
  it('queues nothing before a release is picked', async () => {
    const onAdded = vi.fn();
    const host = moduleHost();
    const { result } = renderHook(() => useManualGrab(onAdded), host);

    await act(() => result.current.add());

    expect(host.requests).toEqual([]);
    expect(onAdded).not.toHaveBeenCalled();
    expect(result.current.error).toBeNull();
  });
});
