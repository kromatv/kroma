import { memo } from 'react';
import { Avatar } from '#ui/components/atoms/avatar';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Frost } from '#ui/components/atoms/frost';
import { Icon } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { AvatarGroup } from '#ui/components/molecules/avatar-group';
import { useChromeText } from '#ui/components/organisms/player/hooks/use-chrome-text.hook';
import { scaler } from '#ui/components/organisms/player/lib/metrics';
import {
  type OnScreenData,
  type OnScreenNow,
  onScreenAt,
  songLine,
} from '#ui/components/organisms/player/lib/on-screen';
import { styles, sv } from '#ui/core';
import { useT } from '#ui/services/i18n';

const FACE = 30;
const MOST_FACES = 3;

const pill = sv({
  base: {
    bg: 'tint/12',
    border: 'tint/20',
    ':hover': { bg: 'tint/18' },
    ':focus': { bg: 'tint/22', ring: 'focusLift', z: 1 },
    ':press': { bg: 'tint/22' },
  },
});

interface OnScreenStripProps {
  data: OnScreenData;
  /** The second the film is at. */
  cur: number;
  /** The chrome's scale (see ../lib/metrics). */
  scale?: number;
  onPress: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
}

/** Who is on screen and the song playing, in one line over the film. A press opens
 *  the whole list. It stays there through a scene with nobody known in it, so the
 *  remote never loses the control it is on. */
const OnScreenStrip = memo(function OnScreenStrip(props: Readonly<OnScreenStripProps>) {
  const { data, cur, scale = 1, onPress, onFocus, onBlur } = props;
  const t = useT();
  const now = onScreenAt(data, cur * 1000);
  const names = now.cast.map(({ name }) => name).join(', ');
  const song = now.song && songLine(now.song);
  return (
    <Focusable
      ring={false}
      label={[t('player.onScreen'), names, song].filter(Boolean).join(', ')}
      onPress={onPress}
      onFocus={onFocus}
      onBlur={onBlur}
      style={s.fit}
    >
      {({ focused }) => (
        <Strip now={now} names={names} song={song} scale={scale} focused={focused} />
      )}
    </Focusable>
  );
});

interface StripProps {
  now: OnScreenNow;
  names: string;
  song: string | null;
  scale: number;
  focused: boolean;
}

function Strip({ now, names, song, scale, focused }: Readonly<StripProps>) {
  const px = scaler(scale);
  const look = pill(undefined, { focus: focused }).root;
  return (
    <Frost>
      <Box
        row
        align="center"
        gap={px(10)}
        ps={px(8)}
        pe={px(12)}
        py={px(6)}
        minH={Math.max(44, px(44))}
        radius="pill"
        style={[s.fit, look]}
      >
        <Lead now={now} size={px(FACE)} />
        <Words names={names} song={song} scale={scale} />
        <Icon name="chevron-right" size={px(16)} color="text/60" />
      </Box>
    </Frost>
  );
}

function Words({ names, song, scale }: Readonly<Pick<StripProps, 'names' | 'song' | 'scale'>>) {
  const t = useT();
  const sized = useChromeText(scale);
  const px = scaler(scale);
  return (
    <Box shrink={1} minW={0}>
      <Text lines={1} style={[s.names, sized('subtitle')]}>
        {names || song || t('player.onScreen')}
      </Text>
      {names && song ? (
        <Box row align="center" gap={px(5)}>
          <Icon name="music" size={px(13)} color="text/70" />
          <Text lines={1} style={[s.song, sized('subtitle')]}>
            {song}
          </Text>
        </Box>
      ) : null}
    </Box>
  );
}

function Lead({ now, size }: Readonly<{ now: OnScreenNow; size: number }>) {
  const t = useT();
  if (now.cast.length === 0) {
    const icon = now.song ? 'music' : 'users';
    return (
      <Box w={size} h={size} center>
        <Icon name={icon} size={Math.round(size * 0.7)} color="white" />
      </Box>
    );
  }
  const shown = now.cast.slice(0, MOST_FACES);
  return (
    <AvatarGroup.Root label={t('player.onScreen')} size={size} ring="transparent">
      {shown.map(({ id, name, photo }) => (
        <Avatar key={id} name={name} src={photo} circle />
      ))}
    </AvatarGroup.Root>
  );
}

const s = styles({
  fit: { alignSelf: 'flex-start', maxW: '100%' },
  names: { font: 'ui', fontWeight: '600', color: 'white' },
  song: { font: 'ui', fontWeight: '500', color: 'text/70', flexShrink: 1 },
});

export type { OnScreenStripProps };
export { OnScreenStrip };
