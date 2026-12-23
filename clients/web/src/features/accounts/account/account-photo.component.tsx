import type { User } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { Box, IconButton, styles, useStyles } from '@kromatv/ui/kit';
import { type ChangeEvent, useRef } from 'react';
import { AvatarDialog } from '#web/features/accounts/account/avatar-dialog.component';
import { usePickedPhoto } from '#web/features/accounts/account/use-picked-photo.hook';
import { UserAvatar } from '#web/shared/ui/accounts/user-avatar.component';

export const AVATAR = 104;

const sDefinition = styles({
  ring: { borderWidth: 4, borderColor: 'bg', bg: 'bg' },
});

/** The account's photo with the control that replaces it: a picked photo opens
 *  to be framed before it is sent. */
export function AccountPhoto({ user }: Readonly<{ user: User }>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const fileRef = useRef<HTMLInputElement>(null);
  const { picked, pick, close } = usePickedPhoto();

  const onChange = ({ target }: ChangeEvent<HTMLInputElement>) => {
    pick(target.files?.[0]);
    target.value = '';
  };

  return (
    <Box shrink={0}>
      <Box radius="xl" style={s.ring}>
        <UserAvatar name={user.username} avatarUrl={user.avatarUrl} seed={user.id} size={AVATAR} />
      </Box>
      <Box absolute bottom={-9} end={-9} radius="pill" p={3} bg="bg">
        <IconButton
          icon="camera"
          variant="primary"
          diameter={36}
          label={t('account.changePhoto')}
          onPress={() => fileRef.current?.click()}
        />
      </Box>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onChange} />
      {picked ? <AvatarDialog file={picked.file} src={picked.url} onClose={close} /> : null}
    </Box>
  );
}
