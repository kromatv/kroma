import { useT } from '@kromatv/ui';
import {
  Box,
  type BoxProps,
  Focusable,
  Icon,
  type StyleDecl,
  type StyleScope,
  sharedStyle,
  svFor,
  Text,
  useStyleScope,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { type ChangeEvent, useRef } from 'react';
import { usePhotoPreview } from '#web/features/accounts/join/use-photo-preview.hook';
import { Image } from '#web/shared/ui';
import { avatarGradient, initials } from '#web/shared/ui/accounts/user-avatar.component';

const TILE = 112;

const avatarPicker = svFor<{ root: StyleDecl; caption: StyleDecl }>()({
  slots: {
    root: { w: TILE, h: TILE, radius: 'xl', overflow: 'hidden' },
    caption: {
      absolute: true,
      start: 0,
      end: 0,
      bottom: 0,
      py: 4,
      bg: 'black/55',
      opacity: 0,
      _hover: { opacity: 1 },
      _focus: { opacity: 1 },
    },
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

function Caption({ style }: Readonly<{ style: BoxProps['style'] }>) {
  const t = useT();
  return (
    <Box style={style}>
      <Text variant="overline" color="white" textAlign="center">
        {t('common.photo')}
      </Text>
    </Box>
  );
}

interface AvatarTileProps {
  onPick: (photo: File | null) => void;
}

/** The photo of a new account, picked by pressing it: the initials of who it is
 * for until there is one. The caption shows under a pointer or the focus alone,
 * so nothing covers them the rest of the time. */
export function AvatarTile({ onPick, ...person }: Person & Readonly<AvatarTileProps>) {
  const t = useT();
  const chooser = useRef<HTMLInputElement>(null);
  const { preview, show } = usePhotoPreview();
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const photo = event.target.files?.[0] ?? null;
    onPick(photo);
    show(photo);
  };
  const choose = () => chooser.current?.click();
  return (
    <>
      <Focusable sv={avatarPicker} label={t('auth.chooseAvatar')} onPress={choose}>
        {({ slots }) => (
          <>
            {preview ? <Image src={preview} fit="cover" fill /> : <InitialsFace {...person} />}
            <Caption style={slots.caption} />
          </>
        )}
      </Focusable>
      <input ref={chooser} type="file" accept="image/*" hidden onChange={pick} />
    </>
  );
}
