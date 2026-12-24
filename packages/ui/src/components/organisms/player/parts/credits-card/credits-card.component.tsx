import { Box } from '#ui/components/atoms/box';
import { shortStage, sideGutter } from '#ui/components/organisms/player/lib/metrics';
import { CountdownCard } from '#ui/components/organisms/player/parts/countdown-card';
import { styles } from '#ui/core';
import { useT } from '#ui/services/i18n';

/**
 * Minimal shape the credits card needs from the up-next item. Declared locally
 * (rather than importing `UpNextItem`) so this file never hard-depends on the
 * sheet module's build order; the orchestrator passes a compatible object.
 */
export interface CreditsCardItem {
  title: string;
  /** The "kind" line under the title (e.g. "S1 E4" or a genre). */
  subtitle?: string;
  posterUrl?: string | null;
}

export interface CreditsCardProps {
  item: CreditsCardItem;
  /** Remaining whole seconds before autoplay (e.g. 5..0). */
  secondsLeft: number;
  /** Countdown length the ring drains against (e.g. 5). */
  total: number;
  /** The chrome's scale (see ../lib/metrics). */
  scale?: number;
  /** How high it sits above the bottom edge, in real pixels (already scaled). */
  lift: number;
  /** The height of the stage it is drawn over, in real pixels. A short stage
   *  gets the compact card, without the picture. Default 0, unmeasured: the full card. */
  stageHeight?: number;
  onPlay: () => void;
  onCancel: () => void;
}

/**
 * Credits autoplay card (§11): a bottom-right card that surfaces during the
 * closing credits with the next episode, a draining amber countdown ring around
 * the seconds-left number, and a cancel escape. `lift` keeps it above the
 * controls, so each stays in reach of the pointer.
 */
export function CreditsCard(props: Readonly<CreditsCardProps>) {
  const { item, secondsLeft, total, scale = 1, lift, stageHeight = 0, onPlay, onCancel } = props;
  const t = useT();
  const gutter = sideGutter(scale);
  return (
    <Box bottom={lift} start={gutter} end={gutter} style={s.corner}>
      <CountdownCard
        art={item.posterUrl}
        eyebrow={t('player.nextEpisode')}
        title={item.title}
        subtitle={item.subtitle}
        secondsLeft={secondsLeft}
        total={total}
        scale={scale}
        compact={shortStage(stageHeight, scale)}
        secondary={{ label: t('player.cancel'), onPress: onCancel }}
        primary={{
          label: t('player.playNow'),
          icon: 'player-play-filled',
          onPress: onPlay,
        }}
      />
    </Box>
  );
}

const s = styles({
  corner: { absolute: true, align: 'flex-end', z: 38, pointerEvents: 'box-none' },
});
