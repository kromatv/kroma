import { BackButton, Box, styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Loading } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { spacing } from '#mobile/lib/theme';

interface PlayerFrameProps {
  onBack(): void;
  children: ReactNode;
}

/** The player with no picture to show: the way back, and `children` in place
 *  of the picture. */
export function PlayerFrame({ onBack, children }: Readonly<PlayerFrameProps>) {
  const t = useT();
  const insets = useSafeAreaInsets();
  return (
    <Box
      style={[
        s.stage,
        {
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <Box style={s.header}>
        <BackButton variant="scrim" diameter={44} label={t('player.back')} onPress={onBack} />
      </Box>
      {children}
    </Box>
  );
}

/** The player while it asks its server for the title. */
export function WaitingPlayer({ onBack }: Readonly<Pick<PlayerFrameProps, 'onBack'>>) {
  const t = useT();
  return (
    <PlayerFrame onBack={onBack}>
      <Loading label={t('common.loading')} />
    </PlayerFrame>
  );
}

const s = styles({
  stage: { flex: true, bg: 'bg' },
  header: { px: spacing.md, py: spacing.sm, align: 'flex-start' },
});
