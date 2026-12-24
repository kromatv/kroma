import type { CastState } from '@kromatv/client/cast';
import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { TransportControls } from '#mobile/player/chrome/transport-controls.component';

/** The player's own transport, giving its orders to the television. */
export function RemoteTransport({
  state,
  onSkip,
  onTogglePlay,
}: Readonly<{
  state: CastState;
  onSkip(deltaMs: number): void;
  onTogglePlay(): void;
}>) {
  const s = useStyles(sDefinition);
  const waiting = state === 'buffering';
  return (
    <Box style={s.transport}>
      <TransportControls
        compact={false}
        poke={stayPut}
        engine={{
          playing: waiting || state === 'playing',
          waiting,
          togglePlay: onTogglePlay,
          skip: (seconds) => onSkip(seconds * 1000),
        }}
      />
    </Box>
  );
}

function stayPut() {
  return undefined;
}

const sDefinition = styles({
  transport: { h: 96 },
});
