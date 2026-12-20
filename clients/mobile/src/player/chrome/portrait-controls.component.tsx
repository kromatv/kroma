import { Box, styles, useStyles } from '@kromatv/ui/kit';
import type { Transport } from '#mobile/player/engine';
import { TransportControls } from './transport-controls.component';

export function PortraitControls({
  engine,
  poke,
  folded,
}: Readonly<{
  engine: Pick<Transport, 'playing' | 'waiting' | 'togglePlay' | 'skip'>;
  poke(): void;
  folded?: boolean;
}>) {
  const s = useStyles(definition);
  if (folded) {
    return null;
  }
  return (
    <Box fill pointerEvents="box-none">
      <Box style={s.wash} pointerEvents="none" />
      <TransportControls engine={engine} poke={poke} compact />
    </Box>
  );
}

const definition = styles({ wash: { fill: true, bg: 'black/20' } });
