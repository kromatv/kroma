import type { Chapter } from '@kromatv/ui';
import { formatTimecode } from '@kromatv/ui/intl';
import { Box, IconButton, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { spacing, type } from '#mobile/lib/theme';
import { TransportControls } from './chrome/transport-controls.component';
import type { Transport } from './engine';
import { ScrubBar } from './scrub-bar.component';
import type { StoryboardTile } from './use-storyboard.hook';

export function PortraitPlaybackStrip({
  engine,
  chapters,
  tileFor,
  onFullscreen,
  folded = false,
}: Readonly<{
  engine: Omit<Transport, 'player'>;
  chapters?: readonly Chapter[];
  tileFor?: (abs: number) => StoryboardTile | null;
  onFullscreen(): void;
  folded?: boolean;
}>) {
  const s = useStyles(definition);
  const t = useT();
  return (
    <Box style={[s.strip, folded && s.dock]}>
      <ScrubBar
        compact={!folded}
        cur={engine.cur}
        dur={engine.dur}
        buffered={engine.buffered}
        onSeek={engine.seekTo}
        tileFor={tileFor}
        chapters={chapters}
      />
      <Box style={s.row}>
        <Text style={s.time}>
          {formatTimecode(engine.cur)}
          <Text style={s.duration}>{` / ${formatTimecode(engine.dur)}`}</Text>
        </Text>
        {folded ? null : (
          <IconButton
            variant="ghost"
            diameter={44}
            icon="maximize"
            glyph={22}
            label={t('player.fullscreen')}
            onPress={onFullscreen}
          />
        )}
      </Box>
      {folded ? (
        <Box style={s.transport}>
          <TransportControls engine={engine} poke={stayPut} compact={false} />
        </Box>
      ) : null}
    </Box>
  );
}

function stayPut() {
  return undefined;
}

const definition = styles({
  strip: { px: spacing.md },
  dock: { pt: spacing.sm, pb: spacing.md },
  transport: { h: 96 },
  row: { row: true, between: true, align: 'center', mt: -spacing.sm },
  time: { ...type.caption, color: 'text', fontVariant: ['tabular-nums'] },
  duration: { color: 'textDim' },
});
