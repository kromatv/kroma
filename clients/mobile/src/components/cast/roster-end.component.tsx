import { Box, radius as cornerRadius, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { radius, spacing, type } from '#mobile/lib/theme';

/** What follows the televisions listed: that more may still appear, or that
 *  there are none yet. */
export function RosterEnd({ listed }: Readonly<{ listed: number }>) {
  const s = useStyles(sDefinition);
  const t = useT();

  if (listed > 0) {
    return (
      <Box style={s.searchingRow}>
        <Searching />
      </Box>
    );
  }
  return (
    <Box style={s.empty}>
      <Box style={s.emptyDisc}>
        <Icon name="device-tv" size={34} thickness={1.4} color="textMuted" />
      </Box>
      <Text style={s.emptyTitle}>{t('cast.noDevices')}</Text>
      <Text style={s.emptyHint}>{t('cast.noDevicesHint')}</Text>
      <Searching />
    </Box>
  );
}

function Searching() {
  const s = useStyles(sDefinition);
  const t = useT();
  const [pulse] = useState(() => new Animated.Value(0.35));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.35, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Box style={s.searching}>
      <Animated.View style={[s.searchingDot, { opacity: pulse }]} />
      <Text style={s.searchingLabel}>{t('cast.searching')}</Text>
    </Box>
  );
}

const sDefinition = styles({
  empty: { align: 'center', gap: 6, pt: spacing.md, pb: spacing.lg },
  searchingRow: { align: 'center' },
  emptyDisc: {
    center: true,
    w: 84,
    h: 84,
    mb: spacing.sm,
    bg: 'surface3',
    radius: cornerRadius.emptyState,
  },
  emptyTitle: { ...type.section, color: 'text', textAlign: 'center' },
  emptyHint: {
    ...type.caption,
    maxW: 300,
    color: 'textMuted',
    textAlign: 'center',
    lineHeight: 20,
  },
  searching: {
    row: true,
    align: 'center',
    gap: 8,
    px: 14,
    py: 8,
    mt: spacing.md,
    bg: 'surface3',
    radius: radius.pill,
  },
  searchingDot: { w: 7, h: 7, bg: 'accent', radius: cornerRadius.compact },
  searchingLabel: { ...type.small, color: 'textMuted' },
});
