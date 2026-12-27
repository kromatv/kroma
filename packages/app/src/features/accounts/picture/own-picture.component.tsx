import { movingAvatar, type User } from '@kromatv/client/accounts';
import { sizedImageUrl } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Avatar, Box, Focusable, Icon, Spinner, styles, Text } from '@kromatv/ui/kit';
import { AvatarChooser } from '#app/features/accounts/avatar/avatar-chooser.component';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { type OwnPictureProps, useOwnPicture } from './use-own-picture.hook';

const SIZE = 104;

const s = styles({
  press: { radius: 'xl' },
  badge: {
    absolute: true,
    end: -6,
    bottom: -6,
    center: true,
    w: 34,
    h: 34,
    radius: 'pill',
    bg: 'accent',
    borderWidth: 3,
    borderColor: 'bg',
  },
});

function Badge({ busy }: Readonly<{ busy: boolean }>) {
  return (
    <Box style={s.badge}>
      {busy ? (
        <Spinner size={14} thickness={2} color="accentInk" />
      ) : (
        <Icon name="pencil" size={14} thickness={2} color="accentInk" />
      )}
    </Box>
  );
}

interface PictureProps {
  user: User;
  busy: boolean;
  onPress: () => void;
}

function Picture({ user, busy, onPress }: Readonly<PictureProps>) {
  const t = useT();
  const { imageUrl } = useAppPlatform();
  const src = sizedImageUrl(user.avatarUrl ? imageUrl(user.avatarUrl) : null, SIZE);
  return (
    <Focusable style={s.press} label={t('account.changePhoto')} disabled={busy} onPress={onPress}>
      <Avatar
        name={user.username}
        seed={user.id}
        src={src}
        motion={movingAvatar(src)}
        playing
        size={SIZE}
      />
      <Badge busy={busy} />
    </Focusable>
  );
}

/** The picture of the account signed in, changed by pressing it: for one of the
 *  server's avatars, or for a photo of the person's own. Either is saved at once. */
export function OwnPicture(props: Readonly<OwnPictureProps>) {
  const t = useT();
  const { user } = props;
  const { choosing, setChoosing, sending, failed, wear, pick } = useOwnPicture(props);
  return (
    <Box align="center" gap={12}>
      <Picture user={user} busy={sending} onPress={() => setChoosing(true)} />
      {failed ? (
        <Box role="alert">
          <Text variant="meta" color="danger">
            {t('account.avatarFailed')}
          </Text>
        </Box>
      ) : null}
      {choosing ? (
        <AvatarChooser
          wearer={{ name: user.username, seed: user.id, avatarUrl: user.avatarUrl }}
          onChoose={wear}
          onOwnPhoto={() => void pick()}
          onClose={() => setChoosing(false)}
        />
      ) : null}
    </Box>
  );
}
