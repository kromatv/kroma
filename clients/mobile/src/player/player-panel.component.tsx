import { Box, Modal, styles, useStyles, WindowZoom } from '@kromatv/ui/kit';
import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSheetMinHeight } from '#mobile/components/ui';
import { radius, spacing } from '#mobile/lib/theme';

const onIos = () => Platform.OS === 'ios';

type Dock = 'side' | 'bottom';

// iOS blur needs a uniform native corner mask. Extending the docked edges
// beyond a rectangular clip leaves only the exposed corners rounded.
function PanelGlass({ dock }: Readonly<{ dock: Dock }>) {
  const s = useStyles(definition);
  const ios = onIos();
  return (
    <Box pointerEvents="none" style={[StyleSheet.absoluteFill, s.glassBounds]}>
      <Box collapsable={false} style={[s.glassClip, dock === 'side' ? s.pastEnd : s.pastBottom]}>
        <BlurView
          tint="dark"
          intensity={ios ? 60 : 0}
          style={[StyleSheet.absoluteFill, s.glass, !ios && s.solid]}
        />
      </Box>
    </Box>
  );
}

function usePanelStyle(dock: Dock) {
  const s = useStyles(definition);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const minHeight = useSheetMinHeight();
  const paddingBottom = Math.max(insets.bottom, spacing.md);
  if (dock === 'bottom') {
    return [s.bottomPanel, { minHeight, paddingBottom }];
  }
  const aside = {
    width: Math.min(400, width * 0.46),
    paddingTop: insets.top + spacing.sm,
    paddingRight: Math.max(insets.right, spacing.md),
    paddingBottom,
  };
  return [s.sidePanel, aside];
}

function PanelWindow({
  dock,
  onClose,
  children,
}: Readonly<{ dock: Dock; onClose: () => void; children: ReactNode }>) {
  const s = useStyles(definition);
  return (
    // Android resizes the window for the keyboard itself.
    <KeyboardAvoidingView
      behavior={onIos() ? 'padding' : undefined}
      style={dock === 'side' ? s.overlayRow : s.overlayColumn}
    >
      <Pressable style={s.backdrop} onPress={onClose} />
      <Box style={usePanelStyle(dock)}>
        <PanelGlass dock={dock} />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>
          {children}
        </ScrollView>
      </Box>
    </KeyboardAvoidingView>
  );
}

/** The panel every sheet of the player is drawn in: a drawer at the bottom of
 * an upright phone, a column at the side of one on its side. A window of its
 * own, because the app's sheets open behind the player. `onRequestClose` is
 * where Android's Back goes when a view inside it goes back first. */
export function PlayerPanel({
  visible,
  onClose,
  onRequestClose = onClose,
  children,
}: Readonly<{
  visible: boolean;
  onClose: () => void;
  onRequestClose?: () => void;
  children: ReactNode;
}>) {
  const { width, height } = useWindowDimensions();
  const dock = width > height ? 'side' : 'bottom';
  if (!visible) {
    return null;
  }
  return (
    <Modal
      visible
      transparent
      animationType={dock === 'side' ? 'fade' : 'slide'}
      onRequestClose={onRequestClose}
    >
      <WindowZoom>
        <PanelWindow dock={dock} onClose={onClose}>
          {children}
        </PanelWindow>
      </WindowZoom>
    </Modal>
  );
}

const definition = styles({
  overlayRow: { flex: true, row: true, justify: 'flex-end' },
  overlayColumn: { flex: true, justify: 'flex-end', flexDirection: 'column' },
  backdrop: { fill: true, bg: 'black/45' },
  glassBounds: { overflow: 'hidden' },
  glassClip: { fill: true, radius: radius.xl, overflow: 'hidden' },
  glass: { radius: radius.xl, overflow: 'hidden' },
  pastEnd: { end: -radius.xl },
  pastBottom: { bottom: -radius.xl },
  sidePanel: {
    h: '100%',
    ps: spacing.md,
    overflow: 'hidden',
    borderTopStartRadius: radius.xl,
    borderBottomStartRadius: radius.xl,
  },
  bottomPanel: {
    maxH: '70%',
    px: spacing.md,
    pt: spacing.sm,
    overflow: 'hidden',
    borderTopStartRadius: radius.xl,
    borderTopEndRadius: radius.xl,
  },
  solid: { bg: 'surface1/97' },
  scroll: { pt: spacing.xs, pb: spacing.md },
});
