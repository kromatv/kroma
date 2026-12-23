import type { KromaClient } from '@kromatv/client';
import type { CastController } from '@kromatv/client/cast';
import type { Translate } from '@kromatv/i18n';
import { Avatar, toast } from '@kromatv/ui/kit';

const AVATAR = 40;

/** Says on screen that `who` holds a remote for this television now. */
export function sayJoined(
  who: CastController,
  { client, t }: { client: KromaClient; t: Translate },
): void {
  toast({
    message: t('cast.remoteJoined', { user: who.username }),
    detail: who.name,
    icon: (
      <Avatar
        name={who.username}
        seed={who.username}
        size={AVATAR}
        roundness={0.35}
        src={client.media.artwork.resolve(who.avatarUrl ?? undefined, AVATAR)}
      />
    ),
    tone: 'success',
  });
}
