import { AvatarChooser } from '@kromatv/app';
import type { AccountAvatar, User } from '@kromatv/client/accounts';
import { Box, radius as cornerRadius, Icon, Spinner, styles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { Pressable } from 'react-native';
import { Avatar } from '#mobile/components/avatar.component';
import { type Note, ProfileNote } from '#mobile/components/profile/profile-note.component';
import { useSaving } from '#mobile/components/profile/saving.hook';
import { useT } from '#mobile/lib/i18n';
import { pickImage } from '#mobile/lib/device-files';
import { useClient, useSession } from '#mobile/lib/session';
import { spacing } from '#mobile/lib/theme';

export function ProfilePhoto() {
  const { user } = useSession();
  const { choosing, setChoosing, busy, note, wear, pickPhoto } = usePicture();
  return (
    <Box style={s.identity}>
      <Picture user={user} busy={busy} onPress={() => setChoosing(true)} />
      <ProfileNote note={note} />
      {user && choosing ? (
        <AvatarChooser
          wearer={{ name: user.username, seed: user.id, avatarUrl: user.avatarUrl }}
          onChoose={wear}
          onOwnPhoto={() => void pickPhoto()}
          onClose={() => setChoosing(false)}
        />
      ) : null}
    </Box>
  );
}

interface PictureProps {
  user: User | null;
  busy: boolean;
  onPress: () => void;
}

function Picture({ user, busy, onPress }: Readonly<PictureProps>) {
  const t = useT();
  const { artwork } = useClient().media;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={t('account.changePhoto')}
      style={({ pressed }) => [pressed && { opacity: 0.85 }]}
    >
      <Avatar uri={artwork.resolve(user?.avatarUrl)} name={user?.username} size={104} playing />
      <Box style={s.editBadge}>
        {busy ? (
          <Spinner size={14} thickness={2} color="accentInk" />
        ) : (
          <Icon name="pencil" size={14} thickness={2} color="accentInk" />
        )}
      </Box>
    </Pressable>
  );
}

function usePicture() {
  const t = useT();
  const { accounts } = useClient();
  const { user, setUser } = useSession();
  const { busy, note, run } = useSaving();
  const [choosing, setChoosing] = useState(false);

  const show = ({ avatarUrl }: Pick<User, 'avatarUrl'>) => {
    if (user) {
      setUser({ ...user, avatarUrl });
    }
  };
  const wear = async ({ id }: AccountAvatar) => show((await accounts.update({ avatar: id })).user);

  const upload = async (photo: Blob): Promise<Note> => {
    try {
      show(await accounts.uploadAvatar(photo));
      return null;
    } catch {
      return { text: t('account.avatarFailed'), ok: false };
    }
  };

  const pickPhoto = async () => {
    const photo = await pickImage({ allowsEditing: true, aspect: [1, 1] });
    if (photo) {
      setChoosing(false);
      await run(() => upload(photo));
    }
  };

  return { choosing, setChoosing, busy, note, wear, pickPhoto };
}

const s = styles({
  identity: { align: 'center', gap: spacing.xs, mt: spacing.xs },
  editBadge: {
    absolute: true,
    end: -2,
    bottom: -2,
    center: true,
    w: 30,
    h: 30,
    bg: 'accent',
    radius: cornerRadius.photo,
    border: 'bg',
    borderWidth: 3,
  },
});
