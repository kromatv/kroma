import { Box, Button, Icon, styles, Text } from '@kromatv/ui/kit';
import { OnboardingBox, OnboardingTitle } from '#mobile/components/onboarding-screen.component';
import { ErrorBanner } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { radius, spacing, type } from '#mobile/lib/theme';
import { useOpenLink } from './use-open-link.hook';

const s = styles({
  server: {
    row: true,
    align: 'center',
    gap: spacing.sm,
    p: spacing.md,
    bg: 'surface2',
    radius: radius.lg,
  },
  host: { ...type.body, flex: true, fontWeight: '700' },
  caution: { ...type.caption, textAlign: 'center' },
});

/** Names the server the link to `page` leads to, and waits for a press before
 *  it goes there. */
export function LinkAsk({ page }: Readonly<{ page: URL }>) {
  const t = useT();
  const { invited, busy, error, proceed } = useOpenLink(page);
  return (
    <OnboardingBox>
      <OnboardingTitle
        title={t(invited ? 'connect.link.invited' : 'connect.link.title')}
        subtitle={t(invited ? 'connect.link.invitedSub' : 'connect.link.sub')}
      />
      <Box style={s.server}>
        <Icon name="server-2" size={20} color="textMuted" />
        <Text style={s.host}>{page.host}</Text>
      </Box>
      <Text style={s.caution}>{t('connect.link.caution')}</Text>
      <ErrorBanner message={error} />
      <Button label={t('flow.continue')} loading={busy} onPress={() => void proceed()} />
    </OnboardingBox>
  );
}
