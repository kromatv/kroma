import { apiErrorText } from '@kromatv/client';
import type { ReportCategory } from '@kromatv/client/reports';
import { useT } from '@kromatv/ui';
import { useEffect, useState } from 'react';
import { type TvRoutes, useClient, useNav } from '#tv/shared/navigation/router';

// Long enough to read one confirmation sentence from a sofa, short enough
// not to feel stuck.
const DONE_MS = 1800;

interface Draft {
  subjectId: string;
  category: ReportCategory | null;
  message: string;
}

interface Progress {
  state: 'idle' | 'busy' | 'done';
  error: string | null;
}

export interface Report extends Progress {
  draft: Draft;
  change: (over: Partial<Draft>) => void;
  submit: () => void;
}

function useLeaveWhenDone({ state }: Progress): void {
  const { back } = useNav();
  useEffect(() => {
    if (state !== 'done') {
      return undefined;
    }
    const leaving = setTimeout(back, DONE_MS);
    return () => clearTimeout(leaving);
  }, [state, back]);
}

/** Writes a report about a title, or about one of its episodes, and files it
 * with the server. It leaves the screen a moment after the report is in. */
export function useReport({ kind, id }: Pick<TvRoutes['report'], 'kind' | 'id'>): Report {
  const client = useClient();
  const t = useT();
  const [draft, setDraft] = useState<Draft>({ subjectId: id, category: null, message: '' });
  const [progress, setProgress] = useState<Progress>({ state: 'idle', error: null });
  useLeaveWhenDone(progress);

  const submit = () => {
    const { subjectId, category, message } = draft;
    if (!category || progress.state === 'busy') {
      return;
    }
    setProgress({ state: 'busy', error: null });
    const subjectKind = subjectId === id ? kind : 'episode';
    client.reports
      .create({ subjectKind, subjectId, category, message: message.trim() || null })
      .then(() => setProgress({ state: 'done', error: null }))
      .catch((error: unknown) =>
        setProgress({ state: 'idle', error: apiErrorText(error, t('report.failed')) }),
      );
  };

  const change = (over: Partial<Draft>) => setDraft((current) => ({ ...current, ...over }));
  return { ...progress, draft, change, submit };
}
