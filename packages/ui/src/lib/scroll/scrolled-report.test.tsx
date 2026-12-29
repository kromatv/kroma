import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { ScrolledReport } from './scrolled-report';
import { useScrolledReport } from './scrolled-report.hook';

it('tells the screen and the frame around it', () => {
  const own = vi.fn();
  const frame = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ScrolledReport value={frame}>{children}</ScrolledReport>
  );
  const { result } = renderHook(() => useScrolledReport(own), { wrapper });

  result.current(true);

  expect(own).toHaveBeenCalledWith(true);
  expect(frame).toHaveBeenCalledWith(true);
});

it('has nobody to tell on a page with neither', () => {
  const { result } = renderHook(() => useScrolledReport());

  expect(() => result.current(true)).not.toThrow();
});
