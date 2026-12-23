import type { ReactNode } from 'react';
import { MathUtils } from 'three';
import type { Stand } from '#site/lib/devices/plan';

/** Puts a screen, and what holds it, in its place on the floor. */
export function Standing({ stand, children }: Readonly<{ stand: Stand; children: ReactNode }>) {
  const { at, turn, lean, larger } = stand;
  return (
    <group
      position={at}
      scale={larger}
      rotation={[MathUtils.degToRad(-lean), MathUtils.degToRad(turn), 0, 'YXZ']}
    >
      {children}
    </group>
  );
}
