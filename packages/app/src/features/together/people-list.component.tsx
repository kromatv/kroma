import type { UserId } from '@kromatv/client/accounts';
import type { Watcher } from '@kromatv/client/together';
import { isRoomFull } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Button, Callout, ChoiceList, Field, Grid, Skeleton, Text } from '@kromatv/ui/kit';
import type { UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';
import { isSearched, peopleNamed } from '#app/features/together/people-search';
import { WatcherAvatar } from '#app/features/together/watcher-avatar.component';

const FACE_SIZE = 56;
const COMING = ['a', 'b', 'c', 'd'].map((key) => <Skeleton key={key} h={103} radius="lg" />);

function invitedOf(people: readonly Watcher[], values: readonly string[]): UserId[] {
  return people.filter(({ userId }) => values.includes(userId)).map(({ userId }) => userId);
}

interface Picks {
  invite: readonly UserId[];
  onInvite: (next: UserId[]) => void;
  watching?: number;
}

interface PeopleListProps extends Picks {
  people: Pick<UseQueryResult<Watcher[]>, 'data' | 'isError' | 'refetch'>;
}

/** The faces of the people who may be invited to watch together, checked when
 *  picked, in their list's order, with a search over them once they are many,
 *  or a line saying there is nobody. Once the `watching` count already in the
 *  room, by default the one starting it, and the picks fill it, the faces left
 *  unpicked close. */
export function PeopleList({ people, ...picks }: Readonly<PeopleListProps>) {
  const t = useT();
  if (!people.data) {
    return people.isError ? <PeopleLost people={people} /> : <PeopleComing />;
  }
  if (people.data.length === 0) {
    return (
      <Text variant="meta" color="textMuted">
        {t('together.nobody')}
      </Text>
    );
  }
  return <People people={people.data} {...picks} />;
}

function PeopleComing() {
  return (
    <Grid min={100} gap={6} width={520}>
      {COMING}
    </Grid>
  );
}

function PeopleLost({ people }: Readonly<Pick<PeopleListProps, 'people'>>) {
  const t = useT();
  const retry = () => void people.refetch();
  return (
    <Callout.Root tone="danger">
      <Callout.Title>{t('together.peopleFailed')}</Callout.Title>
      <Callout.Actions>
        <Button size="sm" variant="glass" label={t('error.retry')} onPress={retry} />
      </Callout.Actions>
    </Callout.Root>
  );
}

function People({ people, ...picks }: Readonly<Picks & { people: readonly Watcher[] }>) {
  const t = useT();
  const [query, setQuery] = useState('');
  const found = peopleNamed(people, query);
  return (
    <Box gap={16}>
      {isSearched(people) ? <PeopleSearch query={query} onQuery={setQuery} /> : null}
      {found.length > 0 ? (
        <Faces found={found} people={people} {...picks} />
      ) : (
        <Text variant="meta" color="textMuted">
          {t('search.noResults')}
        </Text>
      )}
    </Box>
  );
}

interface PeopleSearchProps {
  query: string;
  onQuery: (next: string) => void;
}

function PeopleSearch({ query, onQuery }: Readonly<PeopleSearchProps>) {
  const label = useT()('together.search');
  return (
    <Field.Root label={label} hideLabel>
      <Field.Input
        type="search"
        icon="search"
        placeholder={label}
        value={query}
        onValueChange={(next) => onQuery(next)}
      />
    </Field.Root>
  );
}

interface FacesProps extends Picks {
  found: readonly Watcher[];
  people: readonly Watcher[];
}

function Faces({ found, people, invite, onInvite, watching }: Readonly<FacesProps>) {
  const t = useT();
  const full = isRoomFull(invite, watching);
  return (
    <ChoiceList.Root
      mode="multiple"
      layout="tiles"
      label={t('together.people')}
      value={invite}
      onValueChange={(next) => onInvite(invitedOf(people, next))}
    >
      {found.map((person) => (
        <ChoiceList.Item
          key={person.userId}
          value={person.userId}
          disabled={full && !invite.includes(person.userId)}
        >
          <ChoiceList.Media>
            <WatcherAvatar watcher={person} size={FACE_SIZE} />
          </ChoiceList.Media>
          <ChoiceList.Label>{person.name}</ChoiceList.Label>
        </ChoiceList.Item>
      ))}
    </ChoiceList.Root>
  );
}
