import { useFormat, useT } from '@kromatv/module-sdk';
import { Box, ListRow, Progress, Text } from '@kromatv/ui/kit';
import { DownloadActionsMenu, type DownloadHandlers } from './download-actions-menu.component';
import { DownloadPoster } from './download-cells.component';
import {
  type DownloadState,
  downloadState,
  type LiveDl,
  percentOf,
  targetPill,
} from './download-state';
import type { DownloadView } from './schemas';

interface DownloadListProps {
  downloads: readonly DownloadView[];
  live: Readonly<Record<string, LiveDl>>;
  busy: boolean;
  handlersFor: (dl: DownloadView) => DownloadHandlers;
}

interface DownloadListRowProps {
  dl: DownloadView;
  live?: LiveDl;
  busy: boolean;
  handlers: DownloadHandlers;
}

function rateOf(state: DownloadState, bytes: (count: number) => string): string | null {
  return state.active && state.stat.downBps > 0 ? `${bytes(state.stat.downBps)}/s` : null;
}

function useFacts(dl: DownloadView, state: DownloadState): string {
  const t = useT();
  const fmt = useFormat();
  const statusKey: string = `downloads.st.${state.status}`;
  const facts = [
    targetPill(dl),
    dl.tmdbId === null ? t('downloads.unlinked') : null,
    t(statusKey),
    state.progress < 1 ? percentOf(state.progress) : null,
    dl.sizeBytes == null ? null : fmt.bytes(dl.sizeBytes),
    rateOf(state, fmt.bytes),
  ];
  return facts.filter((fact) => fact !== null).join(' · ');
}

function DownloadListRow({ dl, live, busy, handlers }: Readonly<DownloadListRowProps>) {
  const state = downloadState(dl, live);
  const facts = useFacts(dl, state);
  return (
    <ListRow.Root>
      <ListRow.Leading>
        <DownloadPoster dl={dl} />
      </ListRow.Leading>
      <ListRow.Label>{dl.title}</ListRow.Label>
      <ListRow.Hint lines={2}>{facts}</ListRow.Hint>
      <Box mt={6}>
        <Progress value={state.progress} color={state.tone} thickness={4} rounded />
      </Box>
      {dl.error ? (
        <Text variant="meta" color="dangerHover" lines={2}>
          {dl.error}
        </Text>
      ) : null}
      <ListRow.Trailing>
        <DownloadActionsMenu dl={dl} state={state} busy={busy} handlers={handlers} />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

/** The queue as a phone reads it: one row per download, its title, then what
 *  it is doing in one line of facts, then its progress. */
export function DownloadList({ downloads, live, busy, handlersFor }: Readonly<DownloadListProps>) {
  return (
    <ListRow.Group>
      {downloads.map((dl) => (
        <DownloadListRow
          key={dl.id}
          dl={dl}
          live={live[dl.id]}
          busy={busy}
          handlers={handlersFor(dl)}
        />
      ))}
    </ListRow.Group>
  );
}
