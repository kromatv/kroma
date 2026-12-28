import type { RoomId } from '@kromatv/client/together';
import { roomLinkPath } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Button, Text } from '@kromatv/ui/kit';
import { useMutation } from '@tanstack/react-query';
import { useAppPlatform, useSignedInClient } from '#app/shared/platform/app-platform';

type RoomShare = Readonly<{ roomId: RoomId }>;

function ShareLink({ roomId, share }: RoomShare & Readonly<{ share: (path: string) => void }>) {
  const t = useT();
  const client = useSignedInClient();
  const link = useMutation({
    mutationFn: () => client.together.link(roomId),
    onSuccess: ({ key }) => share(roomLinkPath(roomId, key)),
  });
  return (
    <>
      <Button
        variant="ghost"
        icon="share"
        label={t('together.shareLink')}
        loading={link.isPending}
        onPress={() => link.mutate()}
      />
      {link.isError ? (
        <Text variant="meta" color="danger">
          {t('together.linkFailed')}
        </Text>
      ) : null}
    </>
  );
}

/** Shares the link to a room, which lets in whoever has an account on the
 *  server and may see its title. Draws nothing on a shell that cannot share. */
export function ShareRoomButton({ roomId }: RoomShare) {
  const { SharePress } = useAppPlatform();
  return SharePress ? (
    <SharePress>{(share) => <ShareLink roomId={roomId} share={share} />}</SharePress>
  ) : null;
}
