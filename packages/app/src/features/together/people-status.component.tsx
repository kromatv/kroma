import type { UserId } from '@kromatv/client/accounts';
import type { Watcher } from '@kromatv/client/together';
import { isRoomFull, roomPlaces } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Text } from '@kromatv/ui/kit';

interface PeopleStatusProps {
  people: readonly Watcher[] | undefined;
  invite: readonly UserId[];
  watching?: number;
  failure?: string | null;
}

function placesLine(t: Translate, invite: readonly UserId[], watching?: number): string {
  if (isRoomFull(invite, watching)) {
    return t('together.full');
  }
  return invite.length > 0
    ? t('together.willInvite', { count: invite.length })
    : t('together.inviteUpTo', { count: roomPlaces(watching) });
}

/** The line beside the button that ends a pick of `people`: how many may be
 *  invited, how many will be, or that the room is full, counting the `watching`
 *  already in it, by default the one starting it. A `failure` takes its place. */
export function PeopleStatus({ people, invite, watching, failure }: Readonly<PeopleStatusProps>) {
  const t = useT();
  const line = people?.length ? placesLine(t, invite, watching) : null;
  return (
    <Box shrink={1} accessibilityLiveRegion="polite">
      {failure || line ? (
        <Text variant="meta" color={failure ? 'danger' : 'textMuted'}>
          {failure ?? line}
        </Text>
      ) : null}
    </Box>
  );
}
