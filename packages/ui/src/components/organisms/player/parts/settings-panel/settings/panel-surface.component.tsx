import type { ReactNode } from 'react';
import { Animated, Pressable } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { PANEL_MAX } from '#ui/components/organisms/player/lib/metrics';
import { playerStyle } from '#ui/components/organisms/player/lib/style';
import { type StyleScope, sharedStyle, style, styles, useStyleScope, useStyles } from '#ui/core';
import { FocusColumn, FocusScope, useLockFocusBehind } from '#ui/lib/focus/focus-scope.component';
import { usePanelTravel } from '#ui/lib/player/panel-travel.hook';
import { VIRTUAL_FOCUS } from '#ui/lib/player/virtual-focus';
import { FocusScroll } from '#ui/lib/scroll/focus-scroll.component';
import { useT } from '#ui/services/i18n';
import { ROW_INSET } from './panel-style';
import { TitleBar } from './title-bar.component';

const FILL = style({ flex: true, minH: 0 });
const ROW_ROOM = 12;
const UNMEASURED = '44%';
const PAD_X = 58;
const PAD_Y = 56;

const veilTo = (end: number | string, scope: StyleScope) =>
  sharedStyle(`settings:veil:${end}`, { end }, scope);

const panelWidth = (width: number | string, scope: StyleScope) =>
  sharedStyle(`settings:panel:${width}`, { width, maxWidth: PANEL_MAX }, scope);

const listPad = (px: (n: number) => number, scope: StyleScope) =>
  sharedStyle(
    `settings:pad:${px(PAD_X)}`,
    {
      paddingHorizontal: px(PAD_X) - ROW_INSET,
      paddingTop: px(ROW_ROOM),
      paddingBottom: px(PAD_Y),
    },
    scope,
  );

interface PanelRowsProps {
  title: string;
  /** Absent in the menu, which has nothing above it. */
  back?: () => void;
  /** Absent unless the panel covers the stage, which leaves no scrim to tap. */
  close?: () => void;
  px: (n: number) => number;
  children: ReactNode;
}

function PanelRows({ title, back, close, px, children }: Readonly<PanelRowsProps>) {
  const scope = useStyleScope();
  return (
    <FocusColumn style={FILL}>
      <Box px={px(PAD_X)} pt={px(PAD_Y)}>
        <TitleBar title={title} back={back} onClose={close} px={px} />
      </Box>
      <FocusScroll
        style={FILL}
        contentStyle={listPad(px, scope)}
        reveal="nearest"
        offsetFromStart={px(ROW_ROOM)}
      >
        {children}
      </FocusScroll>
    </FocusColumn>
  );
}

interface PanelSurfaceProps extends PanelRowsProps {
  width?: number;
  shown: boolean;
  /** Names what the panel holds: the focus opens afresh on each new one. */
  entryKey: string;
  onClose: () => void;
}

/** The panel's own box, sliding over the player, and the scrim beside it. Its title stays
 * while its rows scroll. */
export function PanelSurface({
  width,
  shown,
  entryKey,
  onClose,
  ...rows
}: Readonly<PanelSurfaceProps>) {
  const s = useStyles(playerStyle);
  const scope = useStyleScope();
  const travel = usePanelTravel(shown, width ?? PANEL_MAX);
  useLockFocusBehind(shown);

  return (
    <>
      <Scrim end={width ?? UNMEASURED} live={shown} onPress={onClose} />
      <Animated.View style={[s.panel, panelWidth(width ?? UNMEASURED, scope), travel]}>
        <FocusScope bridge={false} active={shown} entryKey={entryKey}>
          <PanelRows {...rows} />
        </FocusScope>
      </Animated.View>
    </>
  );
}

interface ScrimProps {
  end: number | string;
  live: boolean;
  onPress: () => void;
}

/** Press-to-close scrim (mirrors Back for a pointer, §15). `end` matches exactly
 *  what the panel leaves behind, not a 56% that only agreed with the panel at its
 *  design width. */
function Scrim({ end, live, onPress }: Readonly<ScrimProps>) {
  const s = useStyles(scrimDefinition);
  const scope = useStyleScope();
  const t = useT();

  return (
    <Pressable
      {...VIRTUAL_FOCUS}
      accessibilityRole="button"
      accessibilityLabel={t('common.close')}
      onPress={onPress}
      style={[s.box, veilTo(end, scope), live ? s.live : s.inert]}
    />
  );
}

const scrimDefinition = styles({
  box: { position: 'absolute', top: 0, bottom: 0, start: 0, zIndex: 41 },
  live: { pointerEvents: 'auto' },
  inert: { pointerEvents: 'none' },
});
