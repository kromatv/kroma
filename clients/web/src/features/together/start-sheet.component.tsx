import type { MediaItem } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Dialog, Text } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useRoomStart } from '#web/features/together/use-room-start.hook';
import { useKromaClient } from '#web/shared/lib/providers/web-runtime';
import { PeopleList } from '#web/shared/ui/together/people-list.component';

/** The one sheet Watch together opens on `item`: the people who may watch it
 *  with the viewer, checked or not, and Start. */
export function StartSheet({
  item,
  title,
  onClose,
}: Readonly<{ item: MediaItem; title: string; onClose: () => void }>) {
  const t = useT();
  const client = useKromaClient();
  const people = useQuery(client.query.together.people(item.id));
  const { invite, setInvite, start, busy, failed } = useRoomStart(item);
  return (
    <Dialog.Root open onClose={onClose} title={t('together.watch')} description={title} width="sm">
      <Dialog.Panel>
        <PeopleList people={people.data} invite={invite} onInvite={setInvite} />
        {failed ? (
          <Text variant="meta" color="danger">
            {t('together.startFailed')}
          </Text>
        ) : null}
      </Dialog.Panel>
      <Dialog.Footer>
        <Dialog.Actions onConfirm={start} confirmLabel={t('together.start')} busy={busy} />
      </Dialog.Footer>
    </Dialog.Root>
  );
}
