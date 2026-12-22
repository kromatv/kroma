import {
  Box,
  radius as cornerRadius,
  Icon,
  Spinner,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { Pressable } from 'react-native';
import { Avatar } from '#mobile/components/avatar.component';
import { type Note, ProfileNote } from '#mobile/components/profile/profile-note.component';
import { useSaving } from '#mobile/components/profile/saving.hook';
import { useT } from '#mobile/lib/i18n';
import { pickImage } from '#mobile/lib/device-files';
import { useClient, useSession } from '#mobile/lib/session';
import { spacing, type } from '#mobile/lib/theme';

export function ProfilePhoto() {
  const s = useStyles(sDefinition);
  const t = useT();
  const { user } = useSession();
  const avatar = useClient().media.artwork.resolve(user?.avatarUrl);
  const { busy, note, pickPhoto } = usePhotoUpload();

  return (
    <Box style={s.identity}>
      <Pressable
        onPress={() => void pickPhoto()}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={t('account.changePhoto')}
        style={({ pressed }) => [pressed && { opacity: 0.85 }]}
      >
        <Avatar uri={avatar} name={user?.username} size={104} />
        <Box style={s.editBadge}>
          {busy ? (
            <Spinner size={14} thickness={2} color="accentInk" />
          ) : (
            <Icon name="camera" size={14} thickness={2} color="accentInk" />
          )}
        </Box>
      </Pressable>
      <Text style={s.photoHint}>{t('account.photoHint')}</Text>
      <ProfileNote note={note} />
    </Box>
  );
}

function usePhotoUpload() {
  const t = useT();
  const client = useClient();
  const { user, setUser } = useSession();
  const { busy, note, run } = useSaving();

  const upload = async (photo: Blob): Promise<Note> => {
    try {
      const { avatarUrl } = await client.accounts.uploadAvatar(photo);
      if (user) {
        setUser({ ...user, avatarUrl });
      }
      return null;
    } catch {
      return { text: t('account.avatarFailed'), ok: false };
    }
  };

  const pickPhoto = async () => {
    const photo = await pickImage({ allowsEditing: true, aspect: [1, 1] });
    if (photo) {
      await run(() => upload(photo));
    }
  };

  return { busy, note, pickPhoto };
}

const sDefinition = styles({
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
  photoHint: { ...type.small, mt: 2, textAlign: 'center' },
});
