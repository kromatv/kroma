import { type ReportSubject, useLeaveOnceSent, useReportDraft } from '@kromatv/core/react';
import { useRouter } from 'expo-router';
import { useT } from '#mobile/lib/i18n';
import { goBack } from '#mobile/lib/nav';
import { useClient } from '#mobile/lib/session';

const THANKS_MS = 1400;

/** A report being written on a title. Once sent, the page thanks the viewer
 *  for a moment and goes back on its own. */
export function useProblemReport(subject: ReportSubject) {
  const client = useClient();
  const router = useRouter();
  const t = useT();
  const report = useReportDraft({ client, subject, failed: t('report.failed') });
  useLeaveOnceSent(report, THANKS_MS, () => goBack(router));
  return report;
}
