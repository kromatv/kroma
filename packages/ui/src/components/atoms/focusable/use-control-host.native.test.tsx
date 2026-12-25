// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { FocusableProps } from './focusable-types';
import { useControlHost } from './use-control-host.hook';

const claimed = (props: FocusableProps) =>
  renderHook(() => useControlHost(props, { current: null })).result.current.a11yState;

it('offers what else a control does beside the state it claims', () => {
  const archive = { key: 'archive', label: 'Archive', onSelect: vi.fn() };

  expect(claimed({ selected: true, a11yActions: [archive] })).toMatchObject({
    accessibilityState: { selected: true },
    accessibilityActions: [{ name: 'archive', label: 'Archive' }],
  });
});

it('claims nothing for a control that says nothing of itself', () => {
  expect(claimed({ label: 'Play' })).toBeUndefined();
});
