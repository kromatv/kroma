import { useMemo, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';
import { defaultLayout, limitsFor, type PanelLimit, solve } from './resizable-layout';
import type { Parts } from './resizable-parts';
import { HANDLE_THICKNESS } from './resizable-seam-shape';

/** The length a group has for its panels, and what each may take of it. */
export interface GroupRoom {
  /** Points the panels share, the seams' own thickness already taken off. */
  readonly available: number;
  readonly limits: readonly PanelLimit[];
  /** The layout the group opens at. A size in points only counts once the group
   *  is measured, so this moves with the window until somebody moves a seam. */
  readonly opened: readonly number[];
}

interface Opening {
  orientation: GroupOrientation;
  openAt: readonly number[] | undefined;
}

/** Measures a group, and works out what its panels may take. */
export function useGroupRoom({ specs, seams }: Parts, { orientation, openAt }: Opening) {
  const [length, setLength] = useState(0);
  const available = Math.max(0, length - seams * HANDLE_THICKNESS);
  const limits = useMemo(() => limitsFor(specs, available), [specs, available]);
  const opened = useMemo(
    () => solve(openAt ?? defaultLayout(specs, available), limits),
    [openAt, specs, available, limits],
  );
  const measure = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    setLength(Math.round(orientation === 'horizontal' ? width : height));
  };
  const room: GroupRoom = { available, limits, opened };
  return { room, measure };
}
