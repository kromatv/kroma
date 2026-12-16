// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { createContext, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { useRequiredContext } from './required-context.hook';

const IndexContext = createContext<number | null>(null);

const wrapper = ({ children }: { children: ReactNode }) => (
  <IndexContext value={0}>{children}</IndexContext>
);

describe('useRequiredContext', () => {
  it('hands back what the provider above holds, even a falsy value', () => {
    const { result } = renderHook(() => useRequiredContext(IndexContext, 'no index'), { wrapper });

    expect(result.current).toBe(0);
  });

  it('throws the caller message when no provider is above', () => {
    expect(() =>
      renderHook(() => useRequiredContext(IndexContext, 'useIndex needs <Index>')),
    ).toThrow('useIndex needs <Index>');
  });
});
