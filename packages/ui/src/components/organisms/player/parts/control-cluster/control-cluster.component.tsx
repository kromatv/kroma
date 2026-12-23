import { NavigatorNode } from '@kromatv/spatial-nav/react';
import { memo } from 'react';
import { Box } from '#ui/components/atoms/box';
import {
  type ChromeMetrics,
  CLUSTER_GAP,
  isTransport,
  ROW_GAP,
  scaler,
  TRANSPORT_GAP,
} from '#ui/components/organisms/player/lib/metrics';
import { type ControlId, controlSlot } from '#ui/components/organisms/player/lib/nav';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { ClusterControl } from './cluster-control.component';

const sDefinition = styles({ row: { row: true, align: 'center' } });

export interface ControlClusterProps {
  playing: boolean;
  muted: boolean;
  volume: number;
  /** The loudest the rail reaches. Above 1 the last quarter is a boost zone
   *  past a notch at 100%. Defaults to 1. */
  volumeMax?: number;
  pipActive: boolean;
  fullscreen: boolean;
  /** How the row fits the stage it is drawn on (see ../lib/metrics): WHICH
   *  controls there is room for, the scale they are drawn at, and whether the
   *  volume rail survived. The list is not a separate prop because the row and
   *  the nav machine must agree on it exactly - they read the same one. */
  metrics: ChromeMetrics;
  /** Run a control (mouse click shares this with D-pad OK). */
  onActivate: (id: ControlId) => void;
  /** The navigator's focus landed on a control. */
  onFocus: (id: ControlId) => void;
  /** The navigator's focus left a control. */
  onBlur: (id: ControlId) => void;
  onVolume: (v: number) => void;
  /** Up or Down on the focused volume pill. */
  onVolumeNudge: (dir: -1 | 1) => void;
}

/**
 * The middle control row (§4): centered transport (rewind/play/forward) plus the
 * feature-flagged cluster (next/volume/subtitles/audio/settings/cast/pip/
 * fullscreen). Renders exactly `metrics.controls` (already filtered by feature
 * flags and available width), so it never draws a dead button, and always fits
 * on one line by shrinking then shedding controls (see ../lib/metrics
 * `chromeMetrics`); a shed control is reported via `metrics.overflow`.
 *
 * Memoized: every prop is stable between playback ticks, so the row skips the
 * ~4 Hz timeupdate re-renders the rest of the chrome makes.
 */
export const ControlCluster = memo(function ControlCluster(props: Readonly<ControlClusterProps>) {
  const s = useStyles(sDefinition);
  const { scale, controls, clusterWidth } = props.metrics;
  const px = scaler(scale);
  const draw = (id: ControlId) => (
    <NavigatorNode key={id} index={controlSlot(id)}>
      <ClusterControl {...props} id={id} />
    </NavigatorNode>
  );

  return (
    <FocusRegion style={[s.row, { gap: px(ROW_GAP), paddingTop: px(4) }]}>
      {/* The transport is centred by the two sides being the SAME width, not by
          the middle taking what is left: Yoga folds a min-width into the flex
          base, so a growing side box ends up its own minimum wider than a bare
          spacer and drags the transport half a cluster to the left. The spacer
          is the only thing that gives way, so a stage too narrow for the mirror
          costs the centring rather than overlapping the cluster. */}
      <Box w={clusterWidth} shrink={1} />
      <Box row grow={1} center gap={px(TRANSPORT_GAP)}>
        {controls.filter(isTransport).map(draw)}
      </Box>
      <Box row align="center" justify="flex-end" gap={px(CLUSTER_GAP)} w={clusterWidth}>
        {controls.filter((id) => !isTransport(id)).map(draw)}
      </Box>
    </FocusRegion>
  );
});
