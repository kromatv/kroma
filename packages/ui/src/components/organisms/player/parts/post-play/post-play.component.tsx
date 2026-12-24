import { Animated } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Img } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { useLockFocusBehind } from '#ui/lib/focus/focus-scope.component';
import { useRise } from '#ui/lib/player/rise.hook';
import { gradient } from '#ui/lib/style/css';
import { useT } from '#ui/services/i18n';
import { PostPlayCopy } from './post-play-copy.component';
import { tierOf } from './post-play-tiers';

/**
 * The film offered once this one is over. Declared here rather than reusing
 * `UpNextItem` because a full-bleed hero wants what a card does not: art at
 * stage width, a rating and a synopsis.
 */
export interface PostPlayItem {
  id: string;
  title: string;
  /** The line under the title: year, runtime, codec, already formatted. */
  subtitle?: string;
  /** Out of ten. Drawn as its own amber mark ahead of {@link subtitle}. */
  rating?: number | null;
  /** Synopsis. Drawn in at most three lines. */
  overview?: string | null;
  /** Wide art, requested at {@link POST_PLAY_ART_W}. */
  artUrl?: string | null;
}

export interface PostPlayProps {
  item: PostPlayItem;
  /** The film that just ended, named at the top so the screen says where the
   *  viewer is before it says where they could go. */
  finished: string;
  /** The stage's width, which gives a wide window a larger title. */
  stageWidth: number;
  onPlay: () => void;
  onHome: () => void;
}

/** The width the hero is drawn at, and so the width to ask the server for. */
export const POST_PLAY_ART_W = 1920;

const ART_FILL = 'linear-gradient(135deg, rgba(244,182,66,0.14), rgba(12,12,16,0.98))';
// The copy sits at the foot of the left half, so the art is darkened from that
// corner outwards rather than evenly: a flat scrim over a whole frame reads as
// a dimmed picture instead of a picture with something written on it.
const sDefinition = styles({
  art: { fill: true },
  inert: { pointerEvents: 'none' },
  scrim: gradient(
    'linear-gradient(90deg, rgba(8,8,11,0.94) 0%, rgba(8,8,11,0.7) 44%, transparent 80%)',
  ),
  floor: gradient(
    'linear-gradient(0deg, rgba(8,8,11,0.97) 0%, rgba(8,8,11,0.42) 36%, transparent 64%)',
  ),
  ceiling: gradient('linear-gradient(180deg, rgba(8,8,11,0.72) 0%, transparent 20%)'),
});

/**
 * The end of a film (§10): a full screen naming what just finished, offering
 * the next one to watch, and holding the way back to the home screen. It
 * replaces the chrome rather than sitting over it, and it is the only thing the
 * remote can reach while it is up.
 */
export function PostPlay({ item, finished, stageWidth, onPlay, onHome }: Readonly<PostPlayProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const tier = tierOf({ stageWidth, tv: useEntryDefaults().size === 'tv' });
  const rise = useRise();
  useLockFocusBehind(true);
  return (
    <Box fill z={50} bg="playerBlack">
      <Animated.View style={[s.art, rise.veil]}>
        {/* Heroes favour the upper third: a backdrop wider than the stage is
            cropped, and what it is cropped towards should be the faces rather
            than the floor the copy is written on. */}
        <Img src={item.artUrl ?? null} background={ART_FILL} position="50% 30%" fill priority />
        <Box fill style={[s.inert, s.scrim]} />
        <Box fill style={[s.inert, s.floor]} />
        <Box fill style={[s.inert, s.ceiling]} />
      </Animated.View>
      <Box absolute start={tier.gutter} top={tier.head} end={tier.gutter}>
        <Text lines={1} variant={tier.meta} color="text/50">
          {t('player.finishedWatching', { title: finished })}
        </Text>
      </Box>
      <PostPlayCopy item={item} tier={tier} rise={rise.copy} onPlay={onPlay} onHome={onHome} />
    </Box>
  );
}
