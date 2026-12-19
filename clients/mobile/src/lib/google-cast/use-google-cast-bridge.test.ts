// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeCastSdk } from './fake-sdk.fixture';
import type { GoogleCastSdk } from './sdk';
import { useGoogleCastBridge } from './use-google-cast-bridge.hook';

const native = vi.hoisted((): { sdk: GoogleCastSdk | null } => ({ sdk: null }));

vi.mock('./sdk', () => ({ nativeGoogleCastSdk: () => native.sdk }));

beforeEach(() => {
  native.sdk = null;
});

describe('useGoogleCastBridge', () => {
  it('has no bridge in a build without the Cast SDK', () => {
    const { result } = renderHook(() => useGoogleCastBridge());

    expect(result.current).toBeUndefined();
  });

  it('keeps one bridge over the SDK for as long as it is mounted', () => {
    native.sdk = fakeCastSdk().sdk;
    const { result, rerender } = renderHook(() => useGoogleCastBridge());
    const first = result.current;

    rerender();

    expect(first?.snapshot().available).toBe(false);
    expect(result.current).toBe(first);
  });
});
