import {
  Box,
  Focusable,
  KidsMark,
  type MenuHold,
  Spinner,
  StatusDot,
  styles,
  Text,
} from '@kromatv/ui/kit';
import { type } from '#mobile/lib/theme';
import { Avatar } from './avatar.component';

const TILE_AVATAR = 104;

interface ProfileTileProps extends MenuHold {
  name: string;
  caption?: string | null;
  avatarUri: string | null;
  busy?: boolean;
  disabled?: boolean;
  offline?: boolean;
  unavailable?: boolean;
  locked?: boolean;
  kids?: boolean;
  onPress(): void;
}

export function ProfileTile({
  name,
  caption,
  avatarUri,
  busy,
  disabled,
  offline,
  unavailable,
  locked,
  kids,
  ...control
}: Readonly<ProfileTileProps>) {
  return (
    <Focusable
      {...control}
      disabled={disabled || unavailable}
      style={[s.tile, unavailable && s.tileUnavailable]}
    >
      <Box>
        <Avatar
          uri={avatarUri}
          name={name}
          size={TILE_AVATAR}
          circle={false}
          locked={locked && !busy}
        />
        {kids ? (
          <Box style={s.tileKids}>
            <KidsMark />
          </Box>
        ) : null}
        {busy ? (
          <Box style={s.tileBusy}>
            <Spinner size={24} color="text" />
          </Box>
        ) : null}
      </Box>
      <Text lines={1} style={s.tileName}>
        {name}
      </Text>
      {caption ? (
        <Box style={s.captionRow}>
          <StatusDot online={!offline} size={7} />
          <Text lines={1} style={[s.tileCaption, offline && s.tileCaptionOffline]}>
            {caption}
          </Text>
        </Box>
      ) : null}
    </Focusable>
  );
}

const s = styles({
  tile: { align: 'center', gap: 6 },
  tileUnavailable: { opacity: 0.6 },
  tileBusy: {
    absolute: true,
    top: 0,
    end: 0,
    bottom: 0,
    start: 0,
    center: true,
    bg: 'bg/55',
    radius: Math.round(TILE_AVATAR * 0.16),
  },
  tileKids: { absolute: true, start: 6, bottom: 6 },
  tileName: { ...type.caption, mt: 2, color: 'text', fontWeight: '600' },
  tileCaption: { ...type.small },
  tileCaptionOffline: { color: 'danger' },
  captionRow: { row: true, align: 'center', gap: 5, mt: -2 },
});
