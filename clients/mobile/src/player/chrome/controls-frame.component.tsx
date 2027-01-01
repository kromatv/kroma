import { Box, SHADE, shade, styles } from '@kromatv/ui/kit';
import type { ComponentProps, ReactNode } from 'react';
import { type GestureResponderEvent, StyleSheet, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';
import { rampTo } from '#mobile/lib/ramp';
import { spacing } from '#mobile/lib/theme';
import { PlayerScrubRow } from './scrub-row.component';
import { TitleBar } from './title-bar.component';
import { TransportControls } from './transport-controls.component';
import { useControlsHold } from './use-controls-hold.hook';

const FROM_TOP = rampTo('bottom', [shade(0.65), SHADE.transparent]);
const TO_BOTTOM = rampTo('bottom', [SHADE.transparent, shade(0.85)]);

function Scrims() {
  return (
    <>
      <Box style={s.scrim} pointerEvents="none" />
      <Box style={[s.scrimTop, FROM_TOP]} pointerEvents="none" />
      <Box style={[s.scrimBottom, TO_BOTTOM]} pointerEvents="none" />
    </>
  );
}

type BottomBarProps = Readonly<
  ComponentProps<typeof PlayerScrubRow> & {
    insets: EdgeInsets;
    onBarLayout: (height: number) => void;
    start?: ReactNode;
    end?: ReactNode;
  }
>;

function BottomBar({ insets, onBarLayout, start, end, ...scrub }: BottomBarProps) {
  const clear = {
    paddingBottom: Math.max(insets.bottom, 12),
    paddingLeft: Math.max(insets.left, spacing.md),
    paddingRight: Math.max(insets.right, spacing.md),
  };
  return (
    <Box
      style={[s.bottomBar, clear]}
      onLayout={({ nativeEvent }) => onBarLayout(Math.round(nativeEvent.layout.height))}
    >
      <PlayerScrubRow {...scrub} />
      <Box style={s.actionsRow}>
        <Box style={s.actionsGroup}>{start}</Box>
        <Box style={s.actionsGroup}>{end}</Box>
      </Box>
    </Box>
  );
}

export type ControlsFrameProps = Readonly<
  Omit<BottomBarProps, 'onInteract'> &
    Omit<ComponentProps<typeof TitleBar>, 'children'> & {
      poke: () => void;
      actions?: ReactNode;
      scene?: ReactNode;
    }
>;

/** The full-screen controls every phone player shares. `actions` sit at the
 * end of the title bar and `scene` hangs under it; `start` and `end` are the two groups of shortcuts under
 * the scrub bar. Every press pokes the timer that hides them, and a finger that
 * rests on them holds it off. */
export function ControlsFrame({
  title,
  subtitle,
  onBack,
  actions,
  scene,
  poke,
  ...bar
}: ControlsFrameProps) {
  const touch = useControlsHold(bar.hold);
  const onTouchEnd = ({ nativeEvent }: GestureResponderEvent) => {
    if (nativeEvent.touches.length === 0) {
      touch.give();
    }
  };
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onTouchStart={touch.take}
      onTouchEnd={onTouchEnd}
      onTouchCancel={touch.give}
    >
      <Scrims />
      <Box style={s.top} pointerEvents="box-none">
        <TitleBar title={title} subtitle={subtitle} insets={bar.insets} onBack={onBack}>
          {actions}
        </TitleBar>
        <Box
          style={[s.scene, { start: Math.max(bar.insets.left, spacing.md) }]}
          pointerEvents="box-none"
        >
          {scene}
        </Box>
      </Box>
      <TransportControls engine={bar.engine} poke={poke} compact={false} />
      <BottomBar {...bar} onInteract={poke} />
    </View>
  );
}

const s = styles({
  scrim: { fill: true, bg: 'bg/22' },
  scrimTop: { absolute: true, top: 0, end: 0, start: 0, h: 120 },
  scrimBottom: { absolute: true, end: 0, bottom: 0, start: 0, h: 160 },
  top: { z: 1 },
  scene: { absolute: true, top: '100%', end: spacing.md, pt: spacing.sm },
  bottomBar: { px: spacing.md },
  actionsRow: { row: true, between: true, align: 'center', mt: 10 },
  actionsGroup: { row: true, align: 'center', gap: 12 },
});
