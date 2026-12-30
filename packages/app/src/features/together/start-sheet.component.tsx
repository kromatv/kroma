import type { MediaItem } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box, Dialog, styles } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { PeopleList } from '#app/features/together/people-list.component';
import { isSearched } from '#app/features/together/people-search';
import { PeopleStatus } from '#app/features/together/people-status.component';
import { TitleStrip } from '#app/features/together/title-strip.component';
import { useRoomStart } from '#app/features/together/use-room-start.hook';
import { useSignedInClient } from '#app/shared/platform/app-platform';

/** The one sheet Watch together opens on `item`: what will play, the people who
 *  may watch it with the viewer, checked or not, and Start. */
export function StartSheet({
  item,
  title,
  onClose,
}: Readonly<{ item: MediaItem; title: string; onClose: () => void }>) {
  const t = useT();
  const client = useSignedInClient();
  const people = useQuery(client.query.together.people(item.id));
  const { invite, setInvite, start, busy, failure } = useRoomStart(item);
  return (
    <Dialog.Root
      open
      onClose={onClose}
      title={t('together.watch')}
      width="md"
      fullHeight={isSearched(people.data)}
    >
      <Dialog.Panel>
        <TitleStrip item={item} title={title} />
        <PeopleList people={people} invite={invite} onInvite={setInvite} />
      </Dialog.Panel>
      <Dialog.Footer>
        <Box style={s.foot}>
          <PeopleStatus people={people.data} invite={invite} failure={failure} />
          <Dialog.Actions onConfirm={start} confirmLabel={t('together.start')} busy={busy} />
        </Box>
      </Dialog.Footer>
    </Dialog.Root>
  );
}

const s = styles({
  foot: { gap: 12, '@md': { row: true, align: 'center', justify: 'space-between' } },
});
