import type { CreateReportBody, ReportCategory } from '@kromatv/client/reports';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { goBack } from '#mobile/lib/nav';
import { useClient } from '#mobile/lib/session';

const THANKS_MS = 1400;

/** The title a problem is reported on. */
export type ReportedTitle = Pick<CreateReportBody, 'subjectKind' | 'subjectId'>;

/** A report being written on a title, and where its sending stands. Once sent,
 *  the page thanks the viewer for a moment and goes back on its own. */
export function useProblemReport(title: ReportedTitle) {
  const client = useClient();
  const router = useRouter();
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [message, setMessage] = useState('');
  const [stage, setStage] = useState<'writing' | 'sending' | 'failed' | 'sent'>('writing');

  useEffect(() => {
    if (stage !== 'sent') {
      return undefined;
    }
    const leaving = setTimeout(() => goBack(router), THANKS_MS);
    return () => clearTimeout(leaving);
  }, [stage, router]);

  const send = async () => {
    if (!category) {
      return;
    }
    setStage('sending');
    try {
      await client.reports.create({ ...title, category, message: message.trim() || null });
      setStage('sent');
    } catch {
      setStage('failed');
    }
  };

  return { category, setCategory, message, setMessage, stage, send };
}
