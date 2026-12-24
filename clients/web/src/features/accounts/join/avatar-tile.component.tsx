import { type AccountAvatar, movingAvatar } from '@kromatv/client/accounts';
import { sizedImageUrl } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Avatar,
  Box,
  Focusable,
  Icon,
  type StyleScope,
  sharedStyle,
  styles,
  Text,
  useStyleScope,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { PictureChooser } from '#web/features/accounts/picture-chooser.component';
import { usePhotoPreview } from '#web/features/accounts/join/use-photo-preview.hook';
import { imageUrl } from '#web/shared/lib/connection/api';
import { avatarGradient, initials } from '#web/shared/ui/accounts/user-avatar.component';

const TILE = 112;

const s = styles({
  tile: { radius: 'xl' },
  face: { w: TILE, h: TILE, radius: 'xl', overflow: 'hidden' },
  badge: {
    absolute: true,
    end: -8,
    bottom: -8,
    w: 38,
    h: 38,
    center: true,
    radius: 'pill',
    borderWidth: 4,
    borderColor: 'bg',
    bg: 'accent',
  },
});

const washOf = (seed: string, scope: StyleScope) => {
  const image = avatarGradient(seed);
  return sharedStyle(`avatar:wash:${image}`, { backgroundImage: image }, scope);
};

type Person = Readonly<{ username: string; email: string }>;

function InitialsFace({ username, email }: Person) {
  const scope = useStyleScope();
  useThemeVersion();
  return (
    <Box fill center style={washOf(username || email || 'new', scope)}>
      {username.trim() ? (
        <Text variant="h1" font="display" color="white/85">
          {initials(username)}
        </Text>
      ) : (
        <Icon name="plus" size={34} thickness={1.6} color="white/85" />
      )}
    </Box>
  );
}

interface AvatarTileProps {
  picture: File | AccountAvatar | null;
  onPick: (picture: File | AccountAvatar) => void;
}

interface PictureProps {
  src: string | null;
  onPress: () => void;
}

function Picture({ src, onPress, ...person }: Person & Readonly<PictureProps>) {
  const t = useT();
  return (
    <Focusable style={s.tile} label={t('auth.chooseAvatar')} onPress={onPress}>
      <Box style={s.face}>
        {src ? (
          <Avatar src={src} motion={movingAvatar(src)} size={TILE} roundness={0} />
        ) : (
          <InitialsFace {...person} />
        )}
      </Box>
      <Box style={s.badge}>
        <Icon name="pencil" size={15} thickness={2} color="accentInk" />
      </Box>
    </Focusable>
  );
}

const addressOf = (picture: AccountAvatar) => imageUrl(sizedImageUrl(picture.url, TILE));

/** The picture of a new account, changed by pressing it: the initials of who it
 * is for until there is one. */
export function AvatarTile({ picture, onPick, ...person }: Person & Readonly<AvatarTileProps>) {
  const [choosing, setChoosing] = useState(false);
  const { preview, show } = usePhotoPreview();
  const wear = (worn: File | AccountAvatar) => {
    show(worn instanceof File ? worn : null);
    onPick(worn);
    setChoosing(false);
  };
  const avatar = picture instanceof File ? null : picture;
  return (
    <>
      <Picture
        {...person}
        src={preview ?? (avatar && addressOf(avatar))}
        onPress={() => setChoosing(true)}
      />
      <PictureChooser
        open={choosing}
        wearer={{ name: person.username, avatarUrl: avatar?.url }}
        onChoose={wear}
        onPhoto={wear}
        onClose={() => setChoosing(false)}
      />
    </>
  );
}
