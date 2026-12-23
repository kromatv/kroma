import type { ReactNode } from 'react';
import { Animated, Pressable } from 'react-native';
import { PANEL_MAX } from '#ui/components/organisms/player/lib/metrics';
import { playerStyle } from '#ui/components/organisms/player/lib/style';
import { type StyleScope, sharedStyle, style, styles, useStyleScope, useStyles } from '#ui/core';
import { FocusScope, useLockFocusBehind } from '#ui/lib/focus/focus-scope.component';
import { usePanelTravel } from '#ui/lib/player/panel-travel.hook';
import { VIRTUAL_FOCUS } from '#ui/lib/player/virtual-focus';
import { FocusScroll } from '#ui/lib/scroll/focus-scroll.component';
import { useT } from '#ui/services/i18n';

const SCROLL = style({ flex: true });
const UNMEASURED = '44%';

const veilTo = (end: number | string, scope: StyleScope) =>
  sharedStyle(`settings:veil:${end}`, { end }, scope);

const panelWidth = (width: number | string, scope: StyleScope) =>
  sharedStyle(`settings:panel:${width}`, { width, maxWidth: PANEL_MAX }, scope);

const panelPad = (x: number, y: number, scope: StyleScope) =>
  sharedStyle(`settings:pad:${x}:${y}`, { paddingHorizontal: x, paddingVertical: y }, scope);

interface PanelSurfaceProps {
  width?: number;
  shown: boolean;
  /** Names what the panel holds: the focus opens afresh on each new one. */
  entryKey: string;
  px: (n: number) => number;
  onClose: () => void;
  children: ReactNode;
}

/** The panel's own box, sliding over the player, and the scrim beside it. */
export function PanelSurface({
  width,
  shown,
  entryKey,
  px,
  onClose,
  children,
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
          <FocusScroll
            style={SCROLL}
            contentStyle={panelPad(px(58), px(56), scope)}
            reveal="nearest"
            offsetFromStart={px(12)}
          >
            {children}
          </FocusScroll>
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
