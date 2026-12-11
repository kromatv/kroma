// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it } from 'vitest';
import { ConsoleStage } from '#admin/console.fixture';
import { useModuleApi } from '#admin/use-module-api.hook';

const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
  <ConsoleStage>{children}</ConsoleStage>
);

it('builds the module API once for the console client', () => {
  const { result, rerender } = renderHook(() => useModuleApi(), { wrapper });
  const first = result.current;

  rerender();

  expect(result.current).toBe(first);
  expect(typeof first.fetchInstallPlan).toBe('function');
});
