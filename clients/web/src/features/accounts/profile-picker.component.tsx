import type { StoredSession, UserId } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import {
  AddTile,
  Box,
  Focusable,
  type StyleDecl,
  styles,
  svFor,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { ProfileTile } from '#web/features/accounts/profile-tile.component';

const TILE = 150;

const forgetLink = svFor<{ root: StyleDecl; label: StyleDecl }>()({
  slots: {
    root: { radius: 'sm' },
    label: { color: 'textDim', _hover: { color: 'text' }, _focus: { color: 'text' } },
  },
});

const sDefinition = styles({
  tiles: { columnGap: 28, rowGap: 36, alignContent: 'flex-start' },
});

export interface ProfileChoice {
  id: UserId;
  username: string;
  avatarUrl: string | null;
  remembered: StoredSession | null;
  locked: boolean;
  kids: boolean;
}

function ForgetLink({ onPress }: Readonly<{ onPress: () => void }>) {
  const t = useT();
  return (
    <Focusable sv={forgetLink} label={t('auth.logout')} onPress={onPress}>
      {({ slots }) => (
        <Text variant="meta" style={slots.label}>
          {t('auth.logout')}
        </Text>
      )}
    </Focusable>
  );
}

interface TileActions {
  onPick: (tile: ProfileChoice) => void;
  onForget: (userId: UserId) => void;
}

function PickerTile({ tile, onPick, onForget }: Readonly<TileActions & { tile: ProfileChoice }>) {
  const t = useT();
  return (
    <Box w={TILE} align="center" gap={12}>
      <ProfileTile
        username={tile.username}
        avatarUrl={tile.avatarUrl}
        seed={tile.id}
        locked={tile.locked}
        lockedLabel={t('auth.passwordRequired')}
        kids={tile.kids}
        onPress={() => onPick(tile)}
      />
      {tile.remembered ? <ForgetLink onPress={() => onForget(tile.id)} /> : null}
    </Box>
  );
}

function NewTile({ label, onPress }: Readonly<{ label: string; onPress: () => void }>) {
  return (
    <Box w={TILE} align="center">
      <AddTile label={label} onPress={onPress} />
    </Box>
  );
}

interface ProfilePickerProps extends TileActions {
  tiles: ProfileChoice[];
  error: string | null;
  onAdd: () => void;
  onAddKids?: () => void;
}

function Tiles(props: Readonly<ProfilePickerProps>) {
  const { tiles, onPick, onForget, onAdd, onAddKids } = props;
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Box
      row
      wrap
      w="100%"
      maxW={1100}
      align="flex-start"
      justify="center"
      px={24}
      py={16}
      style={s.tiles}
    >
      {tiles.map((tile) => (
        <PickerTile key={tile.id} tile={tile} onPick={onPick} onForget={onForget} />
      ))}
      <NewTile label={t('auth.addProfile')} onPress={onAdd} />
      {onAddKids ? <NewTile label={t('admin.addKids')} onPress={onAddKids} /> : null}
    </Box>
  );
}

export function ProfilePicker(props: Readonly<ProfilePickerProps>) {
  const t = useT();
  return (
    <Box w="100%" maxW={896} align="center">
      <Text variant="h1" accessibilityRole="header" textAlign="center">
        {t('auth.whoWatching')}
      </Text>
      <Text variant="body" color="textMuted" textAlign="center" maxW={576} mt={12} mb={48}>
        {t('auth.whoWatchingHint')}
      </Text>
      <Tiles {...props} />
      {props.error ? (
        <Text variant="meta" color="danger" mt={32}>
          {props.error}
        </Text>
      ) : null}
    </Box>
  );
}
