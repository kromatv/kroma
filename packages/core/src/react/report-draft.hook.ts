import { apiErrorText, type KromaClient } from '@kromatv/client';
import type { CreateReportBody, ReportCategory } from '@kromatv/client/reports';
import { useEffect, useState } from 'react';

const MESSAGE_LIMIT = 2000;

/** The title a problem is reported on. */
export type ReportSubject = Pick<CreateReportBody, 'subjectKind' | 'subjectId'>;

/** What {@link useReportDraft} starts from. `failed` is said when a refusal
 *  gives no reason. */
export interface ReportOpening {
  client: Pick<KromaClient, 'reports'>;
  subject: ReportSubject;
  failed: string;
  category?: ReportCategory;
}

/** A problem report being written, and where its sending stands. */
export type ReportDraft = ReturnType<typeof useReportDraft>;

/** Writes a report on one title and files it with the server. A refused one
 *  goes back to being written, with the reason. */
export function useReportDraft({ client, subject, failed, category: first }: ReportOpening) {
  const [category, setCategory] = useState(first ?? null);
  const [message, setMessage] = useState('');
  const [phase, setPhase] = useState<'writing' | 'sending' | 'sent'>('writing');
  const [error, setError] = useState<string | null>(null);

  const send = () => {
    if (!category || phase !== 'writing') {
      return;
    }
    setPhase('sending');
    setError(null);
    client.reports.create({ ...subject, category, message: message.trim() || null }).then(
      () => setPhase('sent'),
      (error_: unknown) => {
        setPhase('writing');
        setError(apiErrorText(error_, failed));
      },
    );
  };

  return {
    category,
    setCategory,
    message,
    setMessage: (text: string) => setMessage(text.slice(0, MESSAGE_LIMIT)),
    phase,
    error,
    send,
  };
}

/** Leaves the page `ms` after a report is in, unless the viewer left first. */
export function useLeaveOnceSent({ phase }: ReportDraft, ms: number, leave: () => void): void {
  useEffect(() => {
    if (phase !== 'sent') {
      return undefined;
    }
    const leaving = setTimeout(leave, ms);
    return () => clearTimeout(leaving);
  }, [phase, ms, leave]);
}
