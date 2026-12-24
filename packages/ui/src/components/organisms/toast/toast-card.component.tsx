import { useStyles } from '#ui/core/styles';
import { typeSpec as textRoles, fontSizes as textSizes } from '#ui/core/tokens';
// One notice, drawn. The column it belongs to and the timer's length are the
// host's business (see toast.tsx); this file is the card and its motion.

import { useEffect, useEffectEvent, useState } from 'react';
import { Animated } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Icon } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { type ColorToken, styles } from '#ui/core';
import { hasGlyph } from '#ui/lib/icons/glyphs';
import type { ToastOptions, ToastSize } from './toast';

const SIZES = {
  sm: { well: 40, glyph: 22, gap: 14, px: 20, py: 16 },
  tv: { well: 52, glyph: 28, gap: 18, px: 24, py: 20 },
} as const;

interface ToastFaceProps {
  entry: ToastOptions;
  size: ToastSize;
}

interface ToastCardProps extends ToastFaceProps {
  stay: number;
  from: number;
  onDone: () => void;
}

function ToastCard({ entry, size, stay, from, onDone }: Readonly<ToastCardProps>) {
  const [appear] = useState(() => new Animated.Value(0));
  const done = useEffectEvent(onDone);

  useEffect(() => {
    Animated.timing(appear, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
    const leave = setTimeout(() => {
      Animated.timing(appear, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start(() => done());
    }, stay);
    return () => clearTimeout(leave);
  }, [appear, stay]);

  const translateY = appear.interpolate({ inputRange: [0, 1], outputRange: [from, 0] });
  return (
    <Animated.View style={{ opacity: appear, transform: [{ translateY }] }}>
      <ToastFace entry={entry} size={size} />
    </Animated.View>
  );
}

function ToastFace({ entry, size }: Readonly<ToastFaceProps>) {
  const s = useStyles(sDefinition);
  const { gap, px, py } = SIZES[size];
  const tv = size === 'tv';
  return (
    <Box row align="center" gap={gap} px={px} py={py} radius="xl" style={[s.card, tv && s.tvCard]}>
      {entry.icon ? <Well entry={entry} size={size} /> : null}
      <Box style={s.text}>
        <Text lines={1} style={[s.message, tv && s.tvMessage]}>
          {entry.message}
        </Text>
        {entry.detail ? (
          <Text
            lines={entry.detailLines ?? 1}
            style={[s.detail, tv && s.tvDetail]}
            color="textMuted"
          >
            {entry.detail}
          </Text>
        ) : null}
      </Box>
    </Box>
  );
}

// A NAMED glyph gets the kit's well; anything else (an avatar) is already a
// finished round thing and is drawn as it comes.
function Well({ entry, size }: Readonly<ToastFaceProps>) {
  const s = useStyles(sDefinition);
  const { icon, tone } = entry;
  const { well, glyph } = SIZES[size];
  const named = typeof icon === 'string';
  return (
    <Box w={well} h={well} center radius="circle" style={named ? s.well : undefined}>
      {named && hasGlyph(icon) ? (
        <Icon name={icon} size={glyph} thickness={1.9} color={wellTone(tone)} />
      ) : (
        icon
      )}
    </Box>
  );
}

function wellTone(tone: ToastOptions['tone']): ColorToken {
  return tone === undefined || tone === 'plain' ? 'text' : tone;
}

const sDefinition = styles({
  card: {
    bg: 'overlay',
    border: 'border',
    radius: 'xl',
    maxW: 520,
  },
  tvCard: { maxW: 680 },
  well: { bg: 'tint/8' },
  text: { minW: 0, shrink: 1 },
  message: { font: 'ui', fontSize: textRoles.cardTitle.size, fontWeight: '600' },
  tvMessage: { fontSize: textRoles.labelTv.size },
  detail: { font: 'ui', fontSize: textSizes.compactLabel, mt: 2 },
  tvDetail: { fontSize: textRoles.metaTv.size, mt: 4 },
});

export { ToastCard };
