import { useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Ground } from '#ui/components/atoms/ground';
import { volumeStep } from '#ui/components/organisms/player/lib/fmt';
import { chromeMetrics, GUTTER } from '#ui/components/organisms/player/lib/metrics';
import type { ControlId } from '#ui/components/organisms/player/lib/nav';
import { ControlCluster } from './control-cluster.component';

export const ALL: ControlId[] = [
  'rewind',
  'play',
  'forward',
  'next',
  'volume',
  'subtitles',
  'audio',
  'settings',
  'pip',
  'fullscreen',
];

export interface LiveProps {
  playing: boolean;
  muted: boolean;
  volume: number;
  pipActive: boolean;
  fullscreen: boolean;
}

type Sound = Pick<LiveProps, 'playing' | 'muted' | 'volume'>;

const idle = () => {};

export function Live({ playing, muted, volume, ...rest }: Readonly<LiveProps>) {
  const player = useFakePlayer({ playing, muted, volume });
  const [width, setWidth] = useState(0);
  return (
    <Ground tone="dark" flex>
      <Box
        flex
        justify="flex-end"
        bg="bg"
        px={GUTTER}
        pb={40}
        onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      >
        <ControlCluster
          {...rest}
          {...player}
          metrics={chromeMetrics(ALL, { width })}
          onFocus={idle}
          onBlur={idle}
        />
      </Box>
    </Ground>
  );
}

function useFakePlayer({ playing, muted, volume }: Sound) {
  const [state, setState] = useState({ playing, muted, volume });
  const [args, setArgs] = useState(state);
  if (args.playing !== playing || args.muted !== muted || args.volume !== volume) {
    const next = { playing, muted, volume };
    setArgs(next);
    setState(next);
  }

  return {
    ...state,
    onActivate: (id: ControlId) => setState((prev) => pressed(prev, id)),
    onVolume: (next: number) => setState((prev) => ({ ...prev, muted: false, volume: next })),
    onVolumeNudge: (dir: -1 | 1) =>
      setState((prev) => ({ ...prev, muted: false, volume: volumeStep(prev.volume, dir, 2) })),
  };
}

function pressed(state: Sound, id: ControlId): Sound {
  if (id === 'play') {
    return { ...state, playing: !state.playing };
  }
  return id === 'volume' ? { ...state, muted: !state.muted } : state;
}
