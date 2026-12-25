// A held seam, on the native targets: there is no document to take the keys on,
// and the OS hands every direction to the spatial navigator's bridge. So the
// handle HOLDS the remote for as long as it is held (the bridge does nothing
// while something else owns the input) and reads the directions itself.
//
// Select arrives here rather than as a press for the same reason - a held
// remote never reaches a control - which is what lets the same button that took
// the seam give it back.

import { useEffect, useEffectEvent } from 'react';
import type { HWEvent } from 'react-native';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';
import { useInputGate } from '#ui/lib/input/input-gate';
import { useRemoteEvents } from './remote-events.hook';
import type { ResizableKeysOptions } from './seam-keys-types';
import { isRemoteKeyUp } from './tv-remote';

const MOVES: Record<string, { orientation: GroupOrientation; towards: -1 | 1 }> = {
  left: { orientation: 'horizontal', towards: -1 },
  right: { orientation: 'horizontal', towards: 1 },
  up: { orientation: 'vertical', towards: -1 },
  down: { orientation: 'vertical', towards: 1 },
  swipeLeft: { orientation: 'horizontal', towards: -1 },
  swipeRight: { orientation: 'horizontal', towards: 1 },
  swipeUp: { orientation: 'vertical', towards: -1 },
  swipeDown: { orientation: 'vertical', towards: 1 },
};

const RELEASES = new Set(['select', 'menu', 'back']);

function useResizableKeys({ held, orientation, onNudge, onRelease }: ResizableKeysOptions): void {
  const { holdInput } = useInputGate();
  useEffect(() => (held ? holdInput() : undefined), [held, holdInput]);

  const onRemote = useEffectEvent((event: HWEvent) => {
    if (!held || isRemoteKeyUp(event)) {
      return;
    }
    if (RELEASES.has(event.eventType)) {
      onRelease();
      return;
    }
    const move = MOVES[event.eventType];
    if (move?.orientation === orientation) {
      onNudge(move.towards);
    }
  });

  useRemoteEvents(onRemote);
}

export { useResizableKeys };
