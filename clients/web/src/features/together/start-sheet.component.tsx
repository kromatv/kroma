import type { UserId } from '@kromatv/client/accounts';
import type { MediaItem } from '@kromatv/client/media';
import type { Watcher } from '@kromatv/client/together';
import { isRoomFull } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { ChoiceList, Dialog, Text } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { invitedOf } from '#web/features/together/room-start';
import { useRoomStart } from '#web/features/together/use-room-start.hook';
import { useKromaClient } from '#web/shared/lib/providers/web-runtime';
import { UserAvatar } from '#web/shared/ui/accounts/user-avatar.component';

const AVATAR_SIZE = 32;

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
        <StartNote people={people.data} invite={invite} />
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

function StartNote({ people, invite }: Readonly<Omit<PeopleListProps, 'onInvite'>>) {
  const t = useT();
  if (people?.length === 0) {
    return (
      <Text variant="meta" color="textMuted">
        {t('together.nobody')}
      </Text>
    );
  }
  return isRoomFull(invite) ? (
    <Text variant="meta" color="textMuted">
      {t('together.full')}
    </Text>
  ) : null;
}

interface PeopleListProps {
  people: readonly Watcher[] | undefined;
  invite: readonly UserId[];
  onInvite: (next: UserId[]) => void;
}

function PeopleList({ people, invite, onInvite }: Readonly<PeopleListProps>) {
  const t = useT();
  const full = isRoomFull(invite);
  if (!people?.length) {
    return null;
  }
  return (
    <ChoiceList.Root
      mode="multiple"
      label={t('together.people')}
      value={invite}
      onValueChange={(next) => onInvite(invitedOf(people, next))}
    >
      {people.map((person) => (
        <PersonRow
          key={person.userId}
          person={person}
          closed={full && !invite.includes(person.userId)}
        />
      ))}
    </ChoiceList.Root>
  );
}

function PersonRow({ person, closed }: Readonly<{ person: Watcher; closed: boolean }>) {
  return (
    <ChoiceList.Item value={person.userId} disabled={closed}>
      <ChoiceList.Media>
        <UserAvatar
          name={person.name}
          avatarUrl={person.avatarUrl}
          seed={person.userId}
          size={AVATAR_SIZE}
        />
      </ChoiceList.Media>
      <ChoiceList.Label>{person.name}</ChoiceList.Label>
    </ChoiceList.Item>
  );
}
