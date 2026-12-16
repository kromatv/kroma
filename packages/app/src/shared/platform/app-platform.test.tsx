// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { type AppPlatform, AppPlatformContext, useAppPlatform } from './app-platform';

const SHELL: AppPlatform = {
  imageUrl: (path) => `https://kroma.test${path}`,
  client: null,
  feedback: () => undefined,
};

function inShell({ children }: Readonly<{ children: ReactNode }>) {
  return <AppPlatformContext value={SHELL}>{children}</AppPlatformContext>;
}

describe('the platform a shell hands its screens', () => {
  it('is the one the shell mounted', () => {
    const { result } = renderHook(useAppPlatform, { wrapper: inShell });

    expect(result.current).toBe(SHELL);
  });

  it('refuses an image address outside a shell', () => {
    const { result } = renderHook(useAppPlatform);

    expect(() => result.current.imageUrl('/logo.svg')).toThrow(/AppPlatformContext/);
  });

  it('refuses the client outside a shell', () => {
    const { result } = renderHook(useAppPlatform);

    expect(() => result.current.client).toThrow(/AppPlatformContext/);
  });

  it('has no browser of its own and no touch to answer with outside a shell', () => {
    const { result } = renderHook(useAppPlatform);

    expect(result.current.lan).toBeUndefined();
    expect(result.current.feedback).toBeUndefined();
  });
});
