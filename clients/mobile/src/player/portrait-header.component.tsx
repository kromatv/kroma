import { Box, IconButton, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useT } from '#mobile/lib/i18n';
import { spacing, type } from '#mobile/lib/theme';
import { OutsideRoom } from './room/room-chrome.component';

export function PortraitHeader({
  onBack,
  casting = false,
  onCast,
  onSettings,
  children,
}: Readonly<{
  onBack(): void;
  casting?: boolean;
  onCast?(): void;
  onSettings?(): void;
  children?: ReactNode;
}>) {
  const s = useStyles(definition);
  const t = useT();
  return (
    <Box style={s.header}>
      <IconButton
        variant="ghost"
        diameter={44}
        icon="chevron-left"
        glyph={24}
        label={t('common.back')}
        onPress={onBack}
      />
      <Box style={s.context}>
        <OutsideRoom>
          <Text style={s.label}>{t('player.nowPlaying')}</Text>
        </OutsideRoom>
      </Box>
      <Box style={s.actions}>
        {children}
        {onCast ? (
          <IconButton
            variant="ghost"
            diameter={44}
            icon="cast"
            glyph={21}
            active={casting}
            label={t('cast.moveToTv')}
            onPress={onCast}
          />
        ) : null}
        {onSettings ? (
          <IconButton
            variant="ghost"
            diameter={44}
            icon="settings"
            glyph={21}
            label={t('player.settings')}
            onPress={onSettings}
          />
        ) : null}
      </Box>
    </Box>
  );
}

const definition = styles({
  header: { row: true, align: 'center', px: spacing.sm, pb: spacing.xs },
  context: { flex: true, ms: spacing.xs },
  label: { ...type.caption, color: 'textMuted' },
  actions: { row: true, align: 'center' },
});
