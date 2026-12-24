import type { AvatarShelf } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { AvatarPicker, Box, Spinner, Text } from '@kromatv/ui/kit';

interface AvatarShelvesProps {
  /** Null until the server has sent them. */
  shelves: readonly AvatarShelf[] | null;
  /** Whether the server could not be asked. */
  unread: boolean;
  /** The id of the avatar chosen. */
  value: string | null;
  onPick: (id: string | null) => void;
}

function Shelf({ title, avatars }: Readonly<AvatarShelf>) {
  return (
    <AvatarPicker.Group>
      <AvatarPicker.GroupLabel>{title}</AvatarPicker.GroupLabel>
      {avatars.map(({ id, label, src, motion }) => (
        <AvatarPicker.Item key={id} value={id} label={label} src={src} motion={motion} />
      ))}
    </AvatarPicker.Group>
  );
}

/** Every avatar of the server, row by row. */
export function AvatarShelves({ shelves, unread, value, onPick }: Readonly<AvatarShelvesProps>) {
  const t = useT();
  if (unread) {
    return <Text color="textMuted">{t('account.avatarUnread')}</Text>;
  }
  if (!shelves) {
    return (
      <Box center py={48}>
        <Spinner size={24} thickness={2} />
      </Box>
    );
  }
  return (
    <AvatarPicker.Root label={t('auth.chooseAvatar')} value={value} onValueChange={onPick}>
      {shelves.map((shelf) => (
        <Shelf key={shelf.id} {...shelf} />
      ))}
    </AvatarPicker.Root>
  );
}
