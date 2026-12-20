import { loadSession } from '@kromatv/client/accounts';
import { RoomId } from '@kromatv/client/together';
import { createFileRoute } from '@tanstack/react-router';
import { RoomGone } from '#web/features/together/room-gone.component';
import { openInvitation } from '#web/features/together/room-url';
import { isAuthed } from '#web/shared/lib/connection/api';

export const Route = createFileRoute('/_app/together/$roomId')({
  loader: async ({ params, context: { runtime: webRuntime } }) => {
    if (isAuthed()) {
      const viewer = loadSession()?.user.id ?? null;
      await openInvitation(webRuntime.client.together, RoomId.parse(params.roomId), viewer);
    }
  },
  component: RoomGone,
});
