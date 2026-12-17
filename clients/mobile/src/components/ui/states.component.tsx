// Whole-surface states: what a screen shows instead of content while it is
// loading, empty, or broken, plus the inline error banner forms use.

import { Box, Button, EmptyState, Icon, Spinner, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { radius, spacing, type } from '#mobile/lib/theme';

/** Tinted banner with a shake on message change; renders nothing while
 * `message` is null. */
export function ErrorBanner({ message }: Readonly<{ message: string | null }>) {
  const s = useStyles(sDefinition);

  const [shake] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!message) {
      return;
    }
    fade.setValue(0);
    shake.setValue(0);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 140, useNativeDriver: true }),
      Animated.sequence(
        [8, -7, 5, -3, 0].map((toValue) =>
          Animated.timing(shake, { toValue, duration: 55, useNativeDriver: true }),
        ),
      ),
    ]).start();
  }, [message, fade, shake]);
  if (!message) {
    return null;
  }
  return (
    <Animated.View style={[s.box, { opacity: fade, transform: [{ translateX: shake }] }]}>
      <Icon name="alert-circle" size={17} thickness={2} color="danger" />
      <Text style={s.boxText}>{message}</Text>
    </Animated.View>
  );
}

export function Loading({ label }: Readonly<{ label?: string }>) {
  const s = useStyles(sDefinition);

  return (
    <Box style={s.center}>
      <Spinner size={36} color="textMuted" />
      {label ? <Text style={[s.centerText, s.loadingLabel]}>{label}</Text> : null}
    </Box>
  );
}

/** What a screen shows in place of content its server failed to send: what
 *  went wrong, `message` under it, and a way to ask again when `onRetry` and
 *  `retryLabel` are both given. */
export function ErrorView({
  message,
  retryLabel,
  onRetry,
}: Readonly<{
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}>) {
  const t = useT();
  return (
    <EmptyState.Root layout="fill" icon="alert-triangle">
      <EmptyState.Title>{t('error.serverTitle')}</EmptyState.Title>
      <EmptyState.Hint>{message}</EmptyState.Hint>
      {onRetry && retryLabel ? (
        <EmptyState.Actions>
          <Button variant="glass" icon="refresh" label={retryLabel} onPress={onRetry} />
        </EmptyState.Actions>
      ) : null}
    </EmptyState.Root>
  );
}

const sDefinition = styles({
  box: {
    row: true,
    align: 'center',
    gap: 10,
    px: spacing.sm,
    py: 10,
    bg: 'danger/12',
    radius: radius.md,
    border: 'danger/35',
  },
  boxText: { ...type.caption, flex: true, color: 'dangerHover', fontWeight: '600' },
  center: { flex: true, center: true, p: spacing.lg },
  centerText: { ...type.caption, textAlign: 'center' },
  loadingLabel: { mt: spacing.md },
});
