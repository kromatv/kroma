import type { User } from '@kromatv/client/accounts';
import type { AvatarShelf } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  AvatarPicker,
  Box,
  type FocusHandle,
  FocusScroll,
  styles,
  Text,
  TopFade,
} from '@kromatv/ui/kit';
import type { RefObject } from 'react';
import { useAuth } from '#tv/shared/providers/auth';
import { useAvatarChange } from './use-avatar-change.hook';

const TILE = 132;
const REST = 140;
const RING = 12;

type Entry = RefObject<FocusHandle | null>;

/** The profile's picture in the settings' right pane: every avatar of the
 * server, row by row, and OK puts one on. */
export function AvatarPanel({ entry }: Readonly<{ entry: Entry }>) {
  const { user } = useAuth();
  return user ? <Avatars user={user} entry={entry} /> : null;
}

function Avatars({ user, entry }: Readonly<{ user: User; entry: Entry }>) {
  const t = useT();
  const { unread, failed, ...choice } = useAvatarChange(user, TILE);
  if (unread) {
    return (
      <Text variant="bodyTv" color="textDim">
        {t('account.avatarUnread')}
      </Text>
    );
  }
  return (
    <Box style={s.panel}>
      {failed ? (
        <Text variant="bodyTv" color="danger" mb={24} mx={RING}>
          {t('account.saveFailed')}
        </Text>
      ) : null}
      <TopFade style={s.scroll}>
        <FocusScroll style={s.scroll} contentStyle={s.content} offsetFromStart={REST}>
          <Shelves {...choice} entry={entry} />
        </FocusScroll>
      </TopFade>
    </Box>
  );
}

interface ShelvesProps extends Pick<
  ReturnType<typeof useAvatarChange>,
  'shelves' | 'value' | 'wear'
> {
  entry: Entry;
}

function Shelves({ shelves, value, wear, entry }: Readonly<ShelvesProps>) {
  const t = useT();
  if (!shelves) {
    return null;
  }
  const entryAt = value ?? shelves[0]?.avatars[0]?.id;
  return (
    <AvatarPicker.Root
      label={t('auth.chooseAvatar')}
      value={value}
      onValueChange={(id) => {
        if (id) {
          void wear(id);
        }
      }}
    >
      {shelves.map((shelf) => (
        <Shelf key={shelf.id} shelf={shelf} entry={entry} entryAt={entryAt} />
      ))}
    </AvatarPicker.Root>
  );
}

interface ShelfProps {
  shelf: AvatarShelf;
  entry: Entry;
  entryAt: string | undefined;
}

function Shelf({ shelf, entry, entryAt }: Readonly<ShelfProps>) {
  return (
    <AvatarPicker.Group>
      <AvatarPicker.GroupLabel>{shelf.title}</AvatarPicker.GroupLabel>
      {shelf.avatars.map(({ id, label, src, motion }) => (
        <AvatarPicker.Item
          key={id}
          value={id}
          label={label}
          src={src}
          motion={motion}
          focusHandle={id === entryAt ? entry : undefined}
        />
      ))}
    </AvatarPicker.Group>
  );
}

const s = styles({
  panel: { flex: true, minH: 0, mx: -RING },
  scroll: { flex: true, minH: 0 },
  content: { pt: 24, pb: 96, px: RING },
});
