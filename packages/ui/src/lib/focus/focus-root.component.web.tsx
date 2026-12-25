// Draws no element: it would become the containing block of the absolutely placed screen roots and
// collapse them.

import { NavigatorNode, NavigatorRoot, PointerDeviceProvider } from '@kromatv/spatial-nav/react';
import type { FocusRootProps } from './focus-root.component';

export type { FocusRootProps };

export function FocusRoot({ children, active = true, onEdge }: Readonly<FocusRootProps>) {
  // Starts with the remote's keys: only the first mousemove turns pointer mode on, which a webOS
  // Magic Remote needs too.
  return (
    <PointerDeviceProvider>
      <NavigatorRoot active={active} onEdge={onEdge}>
        <NavigatorNode orientation="vertical">{children}</NavigatorNode>
      </NavigatorRoot>
    </PointerDeviceProvider>
  );
}
