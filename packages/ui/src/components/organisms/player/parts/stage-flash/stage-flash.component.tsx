import type { Translate } from '@kromatv/i18n';
import { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Frost } from '#ui/components/atoms/frost';
import { Text } from '#ui/components/atoms/text';
import { type Px, scaler } from '#ui/components/organisms/player/lib/metrics';
import {
  IconSkipBack,
  IconSkipForward,
} from '#ui/components/organisms/player/parts/icons.component';
import { VolumeGlyph } from '#ui/components/organisms/player/parts/volume-glyph.component';
import { type ColorValue, type StyleScope, sharedStyle, styles, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { formatTimecode } from '#ui/lib/language/intl';
import { FADE_MS, useFadeRise } from '#ui/lib/motion/use-fade-rise.hook';
import { useT } from '#ui/services/i18n';

/** What a keyboard or remote shortcut just did to the film, for the stage to
 *  echo: a seek burst adding up as the presses land, or the level a volume key
 *  set. `null` once nothing is being shown. */
export type StageFlash =
  | { kind: 'seek'; dir: -1 | 1; deltaSec: number; rate?: number }
  | { kind: 'volume'; level: number };

export interface StageFlashProps {
  flash: StageFlash | null;
  /** The chrome's scale (see ../lib/metrics). 1 on a television stage. */
  scale?: number;
  /** How high the pill sits above the bottom edge, in real pixels (already
   *  scaled): clear of the transport while the chrome is up, close to the edge
   *  once it has gone. The same number the skip-intro pill takes. */
  lift: number;
}

function useLinger<T>(value: T | null): T | null {
  const [held, setHeld] = useState(value);
  if (value && held !== value) {
    setHeld(value);
  }
  useEffect(() => {
    if (value) {
      return undefined;
    }
    const out = setTimeout(() => setHeld(null), FADE_MS);
    return () => clearTimeout(out);
  }, [value]);
  return held;
}

function seekLabel(deltaSec: number, t: Translate): string {
  const whole = Math.round(Math.abs(deltaSec));
  return whole < 60 ? t('player.seekSeconds', { n: whole }) : formatTimecode(whole);
}

const padOf = (x: number, y: number, scope: StyleScope) =>
  sharedStyle(`flash:pad:${x}:${y}`, { paddingHorizontal: x, paddingVertical: y }, scope);
const sizeOf = (fontSize: number, scope: StyleScope) =>
  sharedStyle(`flash:size:${fontSize}`, { fontSize }, scope);

/**
 * A transient pill low on the picture, just above the seek bar it describes:
 * the seek so far with its direction, or the volume a key just set. It keeps
 * out of the frame's middle, and draws the last flash while fading out so a
 * run of taps reads as one label counting up.
 */
export function StageFlashView({ flash, scale = 1, lift }: Readonly<StageFlashProps>) {
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  const held = useLinger(flash);
  const fade = useFadeRise(flash != null);
  const px = scaler(scale);
  if (!held) {
    return null;
  }
  const pad = padOf(px(20), px(10), scope);
  return (
    <Box absolute start={0} end={0} bottom={lift} z={12} align="center" style={s.inert}>
      <Animated.View style={fade.style}>
        <Frost amount={10}>
          <Box row align="center" gap={px(10)} radius="pill" bg="black/55" style={pad}>
            {held.kind === 'seek' ? (
              <SeekFace {...held} px={px} />
            ) : (
              <VolumeFace {...held} px={px} />
            )}
          </Box>
        </Frost>
      </Animated.View>
    </Box>
  );
}

type FaceOf<Kind extends StageFlash['kind']> = Readonly<
  Extract<StageFlash, { kind: Kind }> & { px: Px }
>;

function SeekFace({ dir, deltaSec, rate = 1, px }: FaceOf<'seek'>) {
  const t = useT();
  const Glyph = (deltaSec || dir) < 0 ? IconSkipBack : IconSkipForward;
  return (
    <>
      <Glyph size={px(30)} />
      <Words px={px}>{seekLabel(deltaSec, t)}</Words>
      {rate > 1 ? (
        <Words px={px} color="accentText">
          {`\u00d7${rate}`}
        </Words>
      ) : null}
    </>
  );
}

function VolumeFace({ level, px }: FaceOf<'volume'>) {
  const t = useT();
  return (
    <>
      <VolumeGlyph level={level} size={px(26)} />
      <Words px={px}>{t('player.volumeLevel', { percent: Math.round(level * 100) })}</Words>
    </>
  );
}

interface WordsProps {
  px: Px;
  color?: ColorValue;
  children: string;
}

function Words({ px, color = 'white', children }: Readonly<WordsProps>) {
  const scope = useStyleScope();
  return (
    <Text variant="title" color={color} style={sizeOf(px(24), scope)}>
      {children}
    </Text>
  );
}

const sDefinition = styles({ inert: { pointerEvents: 'none' } });
