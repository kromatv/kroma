import { useLeaveOnceSent, useReportDraft } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { type TvRoutes, useClient, useNav } from '#tv/shared/navigation/router';

// Long enough to read one sentence from a sofa.
const DONE_MS = 1800;

export type Report = ReturnType<typeof useReport>;

/** Writes a report about a title, or about one of its episodes, and files it
 * with the server. It leaves the screen a moment after the report is in. */
export function useReport({ kind, id }: Pick<TvRoutes['report'], 'kind' | 'id'>) {
  const client = useClient();
  const { back } = useNav();
  const t = useT();
  const [subjectId, setSubjectId] = useState(id);
  const subject = { subjectKind: subjectId === id ? kind : ('episode' as const), subjectId };
  const draft = useReportDraft({ client, subject, failed: t('report.failed') });
  useLeaveOnceSent(draft, DONE_MS, back);
  return { ...draft, subjectId, setSubjectId };
}
