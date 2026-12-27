import type { AccountAvatar, User } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { Box, IconButton, styles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { PictureChooser } from '#web/features/accounts/picture-chooser.component';
import { AvatarDialog } from '#web/features/accounts/account/avatar-dialog.component';
import { usePickedPhoto } from '#web/features/accounts/account/use-picked-photo.hook';
import { useAuth } from '#web/shared/lib/providers/auth';
import { UserAvatar } from '#web/shared/ui/accounts/user-avatar.component';

export const AVATAR = 104;

const s = styles({
  ring: { borderWidth: 4, borderColor: 'bg', bg: 'bg' },
});

function useWornAvatar() {
  const { client, updateUser } = useAuth();
  return async ({ id }: AccountAvatar) => {
    const { user } = await client.accounts.update({ avatar: id });
    updateUser({ avatarUrl: user.avatarUrl });
  };
}

function ChangePicture({ user }: Readonly<{ user: User }>) {
  const t = useT();
  const { picked, pick, close } = usePickedPhoto();
  const [choosing, setChoosing] = useState(false);
  const shut = () => setChoosing(false);
  return (
    <>
      <IconButton
        icon="pencil"
        variant="primary"
        diameter={36}
        label={t('account.changePhoto')}
        onPress={() => setChoosing(true)}
      />
      <PictureChooser
        open={choosing}
        wearer={{ name: user.username, seed: user.id, avatarUrl: user.avatarUrl }}
        onChoose={useWornAvatar()}
        onPhoto={(photo) => {
          shut();
          pick(photo);
        }}
        onClose={shut}
      />
      {picked ? (
        <AvatarDialog file={picked.file} src={picked.url} onClose={() => close(picked)} />
      ) : null}
    </>
  );
}

/** The account's picture with the control that replaces it: by an avatar of the
 *  server, or by a photo, which opens to be framed before it is sent. */
export function AccountPhoto({ user }: Readonly<{ user: User }>) {
  return (
    <Box shrink={0}>
      <Box radius="xl" style={s.ring}>
        <UserAvatar
          name={user.username}
          avatarUrl={user.avatarUrl}
          seed={user.id}
          size={AVATAR}
          playing
        />
      </Box>
      <Box absolute bottom={-9} end={-9} radius="pill" p={3} bg="bg">
        <ChangePicture user={user} />
      </Box>
    </Box>
  );
}
