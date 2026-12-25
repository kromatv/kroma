import type { ReportSubject } from '@kromatv/core/react';
import { Box, Icon, radius, styles, Text } from '@kromatv/ui/kit';
import { PageHeader } from '#mobile/components/page-header.component';
import { ProblemForm } from '#mobile/components/report/problem-form.component';
import { Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { useProblemReport } from '#mobile/lib/problem-report.hook';
import { spacing, type } from '#mobile/lib/theme';

/** Reports a problem on a film, a series or an episode, shown under `title`. */
export function ReportScreen({
  subject,
  title,
}: Readonly<{ subject: ReportSubject; title: string | undefined }>) {
  const t = useT();
  const report = useProblemReport(subject);
  return (
    <Screen padded={false} scrolls={report.phase !== 'sent'}>
      <PageHeader title={t('report.title')} />
      {report.phase === 'sent' ? (
        <Box style={s.sent}>
          <Box style={s.badge}>
            <Icon name="check" size={30} thickness={2.4} color="accentInk" />
          </Box>
          <Text style={s.thanks}>{t('report.sent')}</Text>
        </Box>
      ) : (
        <ProblemForm title={title} report={report} />
      )}
    </Screen>
  );
}

const s = styles({
  sent: { flex: true, center: true, gap: spacing.md },
  badge: { center: true, w: 68, h: 68, bg: 'accent', radius: radius.success },
  thanks: { ...type.section, textAlign: 'center' },
});
