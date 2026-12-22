import { apiErrorText } from '@kromatv/client';
import type { ReportCategory, ReportSubjectKind } from '@kromatv/client/reports';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { useAuth } from '#web/shared/lib/providers/auth';

const MESSAGE_LIMIT = 2000;

export interface ReportSubject {
  subjectKind: ReportSubjectKind;
  subjectId: string;
}

/** A problem report being written about a title, and what became of it. */
export interface ReportDraft {
  category: ReportCategory;
  setCategory: (category: ReportCategory) => void;
  message: string;
  setMessage: (message: string) => void;
  phase: 'writing' | 'sending' | 'sent';
  error: string | null;
  send: () => void;
}

/** Writes a report about one title and files it with the server. A refused one
 * goes back to being written, with the reason. */
export function useReport({ subjectKind, subjectId }: ReportSubject): ReportDraft {
  const t = useT();
  const { client } = useAuth();
  const [category, setCategory] = useState<ReportCategory>('metadata');
  const [message, setMessage] = useState('');
  const [phase, setPhase] = useState<ReportDraft['phase']>('writing');
  const [error, setError] = useState<string | null>(null);

  const send = () => {
    setPhase('sending');
    setError(null);
    client.reports
      .create({ subjectKind, subjectId, category, message: message.trim() || undefined })
      .then(() => setPhase('sent'))
      .catch((refusal: unknown) => {
        setPhase('writing');
        setError(apiErrorText(refusal, t('report.failed')));
      });
  };

  return {
    category,
    setCategory,
    message,
    setMessage: (text) => setMessage(text.slice(0, MESSAGE_LIMIT)),
    phase,
    error,
    send,
  };
}
