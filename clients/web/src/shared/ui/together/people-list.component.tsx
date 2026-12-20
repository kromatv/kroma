import type { UserId } from '@kromatv/client/accounts';
import type { Watcher } from '@kromatv/client/together';
import { isRoomFull } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { ChoiceList, Text } from '@kromatv/ui/kit';
import { UserAvatar } from '#web/shared/ui/accounts/user-avatar.component';

const AVATAR_SIZE = 32;

function invitedOf(people: readonly Watcher[], values: readonly string[]): UserId[] {
  return people.filter(({ userId }) => values.includes(userId)).map(({ userId }) => userId);
}

interface PeopleListProps {
  people: readonly Watcher[] | undefined;
  invite: readonly UserId[];
  onInvite: (next: UserId[]) => void;
  watching?: number;
}

/** The people who may be invited to watch together, checked when picked, in
 *  their list's order, or a line saying there is nobody. Once the `watching`
 *  count already in the room, by default the one starting it, and the picks
 *  fill it, the rows left unpicked close under a line saying it is full.
 *  Nothing while `people` is loading. */
export function PeopleList({ people, invite, onInvite, watching }: Readonly<PeopleListProps>) {
  const t = useT();
  const full = isRoomFull(invite, watching);
  if (!people) {
    return null;
  }
  return (
    <>
      {people.length > 0 ? (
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
      ) : null}
      <PeopleNote people={people} full={full} />
    </>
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

function PeopleNote({ people, full }: Readonly<{ people: readonly Watcher[]; full: boolean }>) {
  const t = useT();
  if (people.length === 0) {
    return (
      <Text variant="meta" color="textMuted">
        {t('together.nobody')}
      </Text>
    );
  }
  return full ? (
    <Text variant="meta" color="textMuted">
      {t('together.full')}
    </Text>
  ) : null;
}
