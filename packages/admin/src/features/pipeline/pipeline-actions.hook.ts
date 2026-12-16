import { ItemId, ShowId, type SubjectId } from '@kromatv/client/media';
import type { ElementRow } from '@kromatv/client/pipeline';
import { useAdminHost, usePoll, useServerEvents } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { flash } from '#admin/shared/console/table-console';

const POLL_MS = 30000;

const RELOAD_EVENTS: ReadonlySet<string> = new Set([
  'pipeline.stats',
  'job.finished',
  'job.started',
  'item.updated',
  'show.updated',
  'library.updated',
]);

const apiKind = (el: ElementRow): 'item' | 'show' => (el.kind === 'series' ? 'show' : 'item');

const subjectId = (el: ElementRow): SubjectId =>
  el.kind === 'series' ? ShowId.parse(el.id) : ItemId.parse(el.id);

/** Calls `onReload` whenever the server says a stage, a job or a title moved. */
export function usePipelineReloadEvents(onReload: () => void): void {
  useServerEvents((event) => {
    if (RELOAD_EVENTS.has(event.type)) {
      onReload();
    }
  });
}

/** Whether every stage is on hold, polled so another admin's switch shows, and
 *  the switch itself: it moves at once and comes back when the server refuses. */
export function usePipelinePause() {
  const t = useT();
  const { client } = useAdminHost();
  const { data: health } = usePoll(
    ['admin', 'pipeline', 'health'],
    () => client.pipeline.overview(),
    POLL_MS,
  );
  const [paused, setPaused] = useState(false);
  const [seen, setSeen] = useState(health);
  if (seen !== health) {
    setSeen(health);
    setPaused(health?.paused ?? false);
  }
  const toggle = () => {
    const next = !paused;
    setPaused(next);
    void client.pipeline
      .pause(next)
      .then((answer) => {
        setPaused(answer.paused);
        flash(t(next ? 'pipeline.toastPaused' : 'pipeline.toastResumed'));
      })
      .catch(() => setPaused(!next));
  };
  return { paused, toggle };
}

interface ActionOptions {
  allowed: boolean;
  reload: () => void;
}

/** Reprocessing a title and running one of its stages again, which does
 *  nothing unless `allowed`. `busy` holds while the server answers. */
export function useElementActions({ allowed, reload }: Readonly<ActionOptions>) {
  const t = useT();
  const { client } = useAdminHost();
  const [busy, setBusy] = useState(false);
  const run = (change: () => Promise<unknown>, notice: string) => {
    if (!allowed) {
      return;
    }
    setBusy(true);
    void change()
      .then(() => {
        flash(notice);
        reload();
      })
      .catch(() => flash(t('error.serverTitle')))
      .finally(() => setBusy(false));
  };
  const reprocess = (el: ElementRow) =>
    run(
      () => client.pipeline.reprocessSubject(apiKind(el), subjectId(el)),
      t('pipeline.toastReprocess', { title: el.title }),
    );
  const retryStage = (el: ElementRow, stage: string) =>
    run(
      () => client.pipeline.retryElement(apiKind(el), subjectId(el), stage),
      t('pipeline.toastRetry', { stage: t(`pipeline.t.${stage}`) }),
    );
  return { busy, reprocess, retryStage };
}
