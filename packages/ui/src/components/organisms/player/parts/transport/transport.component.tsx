import type { LayoutChangeEvent } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { style, styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { gradient } from '#ui/lib/style/css';
import { formatTimecode } from '#ui/lib/language/intl';
import { useLocale, useT } from '#ui/services/i18n';
import type { StoryboardTile } from '#ui/services/storyboard.hook';
import type { PlayerNav } from '../../hooks/use-player-nav.hook';
import { currentChapter } from '../../lib/chapters';
import { endsAtClock } from '../../lib/fmt';
import { type ChromeMetrics, scaler, sideGutter } from '../../lib/metrics';
import type { Chapter, PlayerController } from '../../types';
import { ControlCluster } from '../control-cluster';
import { SeekBar } from '../seek-bar';

interface TransportProps {
  controller: PlayerController;
  chapters: Chapter[];
  /** Opens the chapter list; absent when the film has none to list. */
  onChapters?: () => void;
  tileAt: (sec: number) => StoryboardTile | null;
  metrics: ChromeMetrics;
  nav: PlayerNav;
  /** Left or Right on the focused seek bar. */
  onSeekNudge: (dir: -1 | 1) => void;
  /** Up or Down on the focused volume pill. */
  onVolumeNudge: (dir: -1 | 1) => void;
  chromeShown: boolean;
  /** The padding the up-next peek claims under the controls, in real pixels: it
   *  is the sheet's own height and is never scaled. */
  bottomInset: number;
  onLayout: (event: LayoutChangeEvent) => void;
}

/** The seek bar over the control row, on the dark foot of the picture. */
function Transport(props: Readonly<TransportProps>) {
  const { metrics, chromeShown, bottomInset, onLayout } = props;
  const s = useStyles(sDefinition);
  const px = scaler(metrics.scale);
  return (
    /* The gradient stays anchored to the screen bottom and the controls are
      lifted above the up-next peek with padding instead, so the peek overlays
      its dark foot rather than the gradient ending in a hard band. */
    <Box
      absolute
      start={0}
      end={0}
      bottom={0}
      z={15}
      px={sideGutter(metrics.scale)}
      pt={px(80)}
      pb={bottomInset}
      opacity={chromeShown ? 1 : 0}
      style={[chromeShown ? s.chromeLive : s.inert, BOTTOM_SCRIM]}
    >
      {/* Measured so the skip-intro pill can sit clear of it; the layout is
        kept while the chrome fades (opacity, not display). */}
      <Box onLayout={onLayout}>
        <TransportSeek {...props} />
        <TransportControls {...props} />
      </Box>
    </Box>
  );
}

function TransportSeek(props: Readonly<TransportProps>) {
  const { controller: c, chapters, onChapters, nav } = props;
  const t = useT();
  const locale = useLocale();
  const shown = c.seekPreview ?? c.cur;
  const chapter = currentChapter(chapters, shown * 1000);
  const endsAt = endsAtClock(c.dur ? (c.dur - c.cur) * 1000 : 0, locale);
  return (
    <SeekBar
      cur={c.cur}
      dur={c.dur}
      bufEnd={c.bufEnd}
      seekPreview={c.seekPreview}
      chapters={chapters}
      tileAt={props.tileAt}
      elapsed={formatTimecode(shown)}
      chapterLabel={chapter?.title || undefined}
      onChapters={onChapters}
      total={formatTimecode(c.dur)}
      endsAt={endsAt ? t('content.endsAtShort', { time: endsAt }) : ''}
      scale={props.metrics.scale}
      onScrub={c.scrubPreview}
      onScrubCommit={c.scrubCommit}
      onActivate={c.togglePlay}
      onNudge={props.onSeekNudge}
      onFocus={() => nav.focus('progress')}
      onBlur={() => nav.blur('progress')}
    />
  );
}

function TransportControls(props: Readonly<TransportProps>) {
  const { controller: c, metrics, nav, onVolumeNudge } = props;
  return (
    <ControlCluster
      playing={c.playing}
      muted={c.muted}
      volume={c.volume}
      volumeMax={c.volumeMax}
      pipActive={c.pipActive}
      fullscreen={c.fullscreen}
      metrics={metrics}
      onActivate={nav.activate}
      onFocus={nav.focus}
      onBlur={nav.blur}
      onVolume={c.setVolume}
      onVolumeNudge={onVolumeNudge}
    />
  );
}

const BOTTOM_SCRIM = style(gradient('linear-gradient(0deg, rgba(0,0,0,0.82), transparent)'));

const sDefinition = styles({
  inert: { pointerEvents: 'none' },
  chromeLive: { pointerEvents: 'box-none' },
});

export { Transport };
