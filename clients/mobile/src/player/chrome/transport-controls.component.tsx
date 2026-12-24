import { SKIP_BACK_ICON, SKIP_FORWARD_ICON } from '@kromatv/ui';
import { Box, Icon, IconButton, Spinner, styles, useStyles } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { colors } from '#mobile/lib/theme';
import type { Transport } from '#mobile/player/engine';

type Playing = Pick<Transport, 'playing' | 'waiting' | 'togglePlay' | 'skip'>;

const FULL = {
  skip: { diameter: 56, glyph: 28 },
  play: 72,
  glyph: 32,
} as const;

const COMPACT = {
  skip: { diameter: 44, glyph: 22 },
  play: 60,
  glyph: 28,
} as const;

type Size = typeof FULL | typeof COMPACT;

function PlayGlyph({
  engine: { playing, waiting },
  size,
}: Readonly<{ engine: Playing; size: Size }>) {
  if (waiting) {
    return <Spinner size={size.glyph} color={colors.accentInk} />;
  }
  return (
    <Icon
      name={playing ? 'player-pause-filled' : 'player-play-filled'}
      size={size.glyph}
      color="accentInk"
    />
  );
}

/** Ten seconds back, play or pause, ten seconds ahead. The button in the middle
 * turns while the film waits for the network. */
export function TransportControls({
  engine,
  poke,
  compact,
}: Readonly<{ engine: Playing; poke(): void; compact: boolean }>) {
  const s = useStyles(definition);
  const t = useT();
  const size = compact ? COMPACT : FULL;
  const pressed = (act: () => void) => () => {
    act();
    poke();
  };
  return (
    <Box style={[s.row, compact && s.compactRow]} pointerEvents="box-none">
      <IconButton
        {...size.skip}
        icon={SKIP_BACK_ICON}
        label={t('player.back10')}
        onPress={pressed(() => engine.skip(-10))}
      />
      <IconButton
        variant="primary"
        diameter={size.play}
        label={engine.playing ? t('player.pause') : t('player.play')}
        onPress={pressed(() => engine.togglePlay())}
      >
        <PlayGlyph engine={engine} size={size} />
      </IconButton>
      <IconButton
        {...size.skip}
        icon={SKIP_FORWARD_ICON}
        label={t('player.fwd10')}
        onPress={pressed(() => engine.skip(10))}
      />
    </Box>
  );
}

const definition = styles({
  row: { flex: true, row: true, center: true, gap: 40 },
  compactRow: { gap: 24 },
});
