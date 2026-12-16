import { I18nProvider } from '@kromatv/ui';
import { OverlayHost, Sidebar } from '@kromatv/ui/kit';
import { layout } from '@kromatv/ui/testing';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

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
  const root = createRootRoute({
    component: () => (
      <I18nProvider locale="en">
        <OverlayHost>{ui}</OverlayHost>
      </I18nProvider>
    ),
  });
  const page = createRoute({ getParentRoute: () => root, path: '$' });
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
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
