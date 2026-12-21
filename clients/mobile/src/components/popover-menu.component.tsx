// Anchored popover menu (iOS-menu style): an elevated card that springs open
// from the trigger's position, with a press-through backdrop. Pure RN Animated,
// reusable for any small option list (seasons, sort, ...).

import {
  Box,
  Icon,
  Modal,
  styles,
  Text,
  useStyles,
  useWindowZoom,
  WindowZoom,
} from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, useWindowDimensions, type View } from 'react-native';
import { radius, spacing, type } from '#mobile/lib/theme';

export interface PopoverAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PopoverItem {
  key: string;
  label: string;
  detail?: string;
  active?: boolean;
  onPress(): void;
}

const MENU_WIDTH = 250;

type Box = [x: number, y: number, width: number, height: number];

/** Measures where `trigger` sits on screen and hands it to `onAnchor`, for the
 * menu to open from. */
export function measureAnchor(trigger: View | null, onAnchor: (anchor: PopoverAnchor) => void) {
  trigger?.measureInWindow((...[x, y, width, height]: Box) => onAnchor({ x, y, width, height }));
}

export function PopoverMenu({
  visible,
  anchor,
  items,
  onClose,
}: Readonly<{
  visible: boolean;
  anchor: PopoverAnchor | null;
  items: PopoverItem[];
  onClose(): void;
}>) {
  const s = useStyles(sDefinition);

  const { width: screenW, height: screenH } = useWindowDimensions();
  const zoom = useWindowZoom();
  const [scale] = useState(() => new Animated.Value(0.85));
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (visible) {
      scale.setValue(0.85);
      opacity.setValue(0);
      Animated.parallel([
        Animated.spring(scale, {
          toValue: 1,
          useNativeDriver: true,
          stiffness: 320,
          damping: 24,
          mass: 0.8,
        }),
        Animated.timing(opacity, { toValue: 1, duration: 120, useNativeDriver: true }),
      ]).start();
    }
  }, [visible, scale, opacity]);

  if (!anchor) {
    return null;
  }
  const x = anchor.x / zoom;
  const y = anchor.y / zoom;
  const left = Math.max(spacing.md, Math.min(x, screenW - MENU_WIDTH - spacing.md));
  const below = y + anchor.height / zoom + 8;
  const maxHeight = Math.min(items.length * 50 + 16, screenH * 0.5);
  const top = below + maxHeight > screenH - 40 ? Math.max(40, y - maxHeight - 8) : below;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <WindowZoom>
        <Pressable style={s.backdrop} onPress={onClose} />
        <Animated.View
          style={[
            s.menu,
            {
              left,
              top,
              maxHeight,
              opacity,
              transform: [{ scale }],
            },
          ]}
        >
          <ScrollView showsVerticalScrollIndicator={false}>
            {items.map((item) => (
              <Pressable
                key={item.key}
                onPress={() => {
                  item.onPress();
                  onClose();
                }}
                style={({ pressed }) => [s.row, pressed && s.rowPressed]}
              >
                <Text style={[s.label, item.active && s.labelActive]}>{item.label}</Text>
                <Box style={s.right}>
                  {item.detail ? <Text style={s.detail}>{item.detail}</Text> : null}
                  {item.active ? (
                    <Icon name="check" size={16} thickness={2.4} color="accentText" />
                  ) : null}
                </Box>
              </Pressable>
            ))}
          </ScrollView>
        </Animated.View>
      </WindowZoom>
    </Modal>
  );
}

const sDefinition = styles({
  backdrop: { flex: true, bg: 'black/25' },
  menu: {
    absolute: true,
    w: MENU_WIDTH,
    px: 6,
    py: 6,
    bg: 'surface2',
    radius: radius.lg,
    transformOrigin: 'top left',
    shadowColor: 'black',
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  row: {
    row: true,
    between: true,
    align: 'center',
    gap: spacing.sm,
    minH: 46,
    px: spacing.sm,
    radius: radius.sm,
  },
  rowPressed: { bg: 'surface3' },
  label: { ...type.body, color: 'text' },
  labelActive: { fontWeight: '800', color: 'accentText' },
  right: { row: true, align: 'center', gap: 8 },
  detail: { ...type.small },
});
