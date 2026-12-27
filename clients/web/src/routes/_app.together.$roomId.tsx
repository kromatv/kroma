import { loadSession } from '@kromatv/client/accounts';
import { RoomId } from '@kromatv/client/together';
import { createFileRoute } from '@tanstack/react-router';
import { RoomGone } from '#web/features/together/room-gone.component';
import { openInvitation, validateLinkSearch } from '#web/features/together/room-url';
import { isAuthed } from '#web/shared/lib/connection/api';

export const Route = createFileRoute('/_app/together/$roomId')({
  validateSearch: validateLinkSearch,
  loaderDeps: ({ search }) => ({ key: search.key }),
  loader: async ({ params, deps, context: { runtime: webRuntime } }) => {
    if (isAuthed()) {
      const viewer = loadSession()?.user.id ?? null;
      const link = { roomId: RoomId.parse(params.roomId), key: deps.key };
      await openInvitation(webRuntime.client.together, link, viewer);
    }
  },
  component: RoomGone,
});
