// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import type { HWEvent } from 'react-native';
import { expect, it, vi } from 'vitest';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';

const remote = vi.hoisted(() => ({ hear: (_event: HWEvent) => {} }));

vi.mock('./remote-events.hook', () => ({
  useRemoteEvents: (handler: (event: HWEvent) => void) => {
    remote.hear = handler;
  },
}));

import { useResizableKeys } from './seam-keys.hook';

interface Seam {
  held: boolean;
  orientation: GroupOrientation;
}

function heard({ held = true, orientation = 'horizontal' }: Partial<Seam>) {
  const onNudge = vi.fn();
  const onRelease = vi.fn();
  renderHook(() => useResizableKeys({ held, orientation, onNudge, onRelease }));
  for (const eventType of ['left', 'swipeRight', 'up', 'select']) {
    remote.hear({ eventType });
  }
  return { nudges: onNudge.mock.calls.flat(), releases: onRelease.mock.calls.length };
}

it('moves a held seam along its own axis, until Select lets it go', () => {
  expect(heard({})).toEqual({ nudges: [-1, 1], releases: 1 });
  expect(heard({ orientation: 'vertical' })).toEqual({ nudges: [-1], releases: 1 });
});

it('leaves the remote alone while nothing is held', () => {
  expect(heard({ held: false })).toEqual({ nudges: [], releases: 0 });
});
