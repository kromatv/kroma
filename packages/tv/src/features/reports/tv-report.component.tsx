import { useFocusNav, useStableCallback } from '@kromatv/ui/kit';
import { useState } from 'react';
import { DetailsStep } from '#tv/features/reports/details-step.component';
import { ReportSent } from '#tv/features/reports/parts.component';
import { ReportForm } from '#tv/features/reports/report-form.component';
import { useReport } from '#tv/features/reports/use-report.hook';
import { useNav, useParams } from '#tv/shared/navigation/router';
import { AuthScreen } from '#tv/shared/ui';

/**
 * "Signaler un problème" from a television: pick what is affected, pick the
 * kind of problem, optionally say more, send (the same `POST /api/reports`
 * the web and mobile clients use).
 */
export function TvReport() {
  const subject = useParams('report');
  const nav = useNav();
  const report = useReport(subject);
  const [typing, setTyping] = useState(false);
  const stopTyping = () => setTyping(false);
  const onBack = useStableCallback(() => (typing ? stopTyping() : nav.back()));
  useFocusNav({ onBack, resetKey: typing ? 'typing' : 'form' });

  if (report.state === 'done') {
    return (
      <AuthScreen>
        <ReportSent />
      </AuthScreen>
    );
  }
  return (
    <AuthScreen>
      {typing ? (
        <DetailsStep
          message={report.draft.message}
          onMessage={(message) => report.change({ message })}
          onDone={stopTyping}
        />
      ) : (
        <ReportForm subject={subject} report={report} onWrite={() => setTyping(true)} />
      )}
    </AuthScreen>
  );
}
