import { AvatarChooser } from '@kromatv/app';
import type { AccountAvatar } from '@kromatv/client/accounts';
import type { AdminUser } from '@kromatv/client/admin';
import { useT } from '@kromatv/ui';
import { Box, Button } from '@kromatv/ui/kit';
import { useState } from 'react';
import { MemberFace } from '#admin/features/users/users-member.component';

const FACE = 72;

interface KidsAvatarProps {
  user: AdminUser;
  picked: AccountAvatar | null;
  onPick: (avatar: AccountAvatar) => void;
}

/** A Kids profile's picture in the member editor, and the way to another avatar:
 *  the one picked shows here until the editor is saved. */
export function KidsAvatar({ user, picked, onPick }: Readonly<KidsAvatarProps>) {
  const t = useT();
  const [choosing, setChoosing] = useState(false);
  const avatarUrl = picked?.url ?? user.avatarUrl;
  return (
    <Box row align="center" gap={16}>
      <MemberFace user={{ ...user, avatarUrl }} size={FACE} />
      <Button
        variant="glass"
        size="sm"
        label={t('auth.chooseAvatar')}
        onPress={() => setChoosing(true)}
      />
      {choosing ? (
        <AvatarChooser
          wearer={{ name: user.username, avatarUrl }}
          onChoose={onPick}
          onClose={() => setChoosing(false)}
        />
      ) : null}
    </Box>
  );
}
