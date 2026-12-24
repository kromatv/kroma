import { I18nProvider } from '@kromatv/ui';
import { OverlayHost, Sidebar } from '@kromatv/ui/kit';
import { layout } from '@kromatv/ui/testing';
import { waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { NOWHERE, showPages } from '#web/shared/lib/navigation/memory-router.fixture';

function measuredRoom(): Element {
  const room = [...document.body.querySelectorAll('div')].find(
    (node) => Reflect.get(node, '__reactLayoutHandler') !== undefined,
  );
  if (!room) {
    throw new Error('the sidebar room is not drawn yet');
  }
  return room;
}

interface Room {
  path?: string;
  width?: number;
}

/** Renders `ui` on a memory router standing at `path`, then hands its first
 *  self-measuring box, a `<Sidebar.Root>`, a room `width` wide. */
export async function showRoute(ui: ReactNode, room: Room = {}) {
  const { path = '/', width = 1280 } = room;
  const router = await showPages(NOWHERE, {
    at: path,
    frame: () => (
      <I18nProvider locale="en">
        <OverlayHost>{ui}</OverlayHost>
      </I18nProvider>
    ),
  });
  layout(await waitFor(measuredRoom), { width, height: 720 });
  return router;
}

interface SidebarRoom extends Room {
  folded?: boolean;
  sheet?: boolean;
}

/** Renders `aside` in a `<Sidebar.Root>` that folds to its icons, through
 *  `showRoute`: a desktop room unless `width` says less. */
export function showInSidebar(aside: ReactNode, room: SidebarRoom = {}) {
  const { folded = false, sheet = false } = room;
  return showRoute(
    <Sidebar.Root collapsible="icon" defaultOpen={!folded} defaultSheetOpen={sheet}>
      <Sidebar.Aside>{aside}</Sidebar.Aside>
    </Sidebar.Root>,
    room,
  );
}
