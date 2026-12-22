import type { MediaItem } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';
import { Alert, type AlertButton } from 'react-native';
import { type DownloadState, useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';

type Downloads = ReturnType<typeof useDownloads>;

type Press = Readonly<{ item: MediaItem; downloads: Downloads; t: Translate }>;

/** What a title's download control wears and what a press on it does. */
export type DownloadAction = Readonly<{
  state: DownloadState;
  offered: boolean;
  icon: IconName;
  label: string;
  progress: number;
  onPress(): void;
}>;

function percentOf(progress: number): number {
  return Math.round(progress * 100);
}

function runningLabel(progress: number, t: Translate): string {
  return progress >= 0
    ? t('offline.downloading', { percent: percentOf(progress) })
    : t('offline.downloading', { percent: '' }).replace('%', '').trim();
}

function waitingLabel(progress: number | null, t: Translate): string {
  const far = progress === null ? t('offline.queued') : `${percentOf(progress)}%`;
  return `${t('offline.smaller')} · ${far}`;
}

function pausedLabel(progress: number, t: Translate): string {
  return progress >= 0 ? `${t('offline.paused')} · ${percentOf(progress)}%` : t('offline.paused');
}

function labelOf(state: DownloadState, t: Translate): string {
  switch (state.status) {
    case 'done':
      return t('offline.downloaded');
    case 'downloading':
      return runningLabel(state.progress, t);
    case 'paused':
      return pausedLabel(state.progress, t);
    case 'queued':
      return t('offline.queued');
    case 'waiting':
      return waitingLabel(state.progress, t);
    default:
      return t('offline.download');
  }
}

const ICONS: Readonly<Record<DownloadState['status'], IconName>> = {
  none: 'download',
  queued: 'download',
  waiting: 'clock',
  downloading: 'download',
  paused: 'player-pause-filled',
  done: 'check',
};

function progressOf(state: DownloadState): number {
  return state.status === 'downloading' || state.status === 'paused' ? state.progress : 0;
}

function askWhileRunning({ item, downloads, t }: Press, first: AlertButton, message?: string) {
  Alert.alert(item.metadata?.title ?? item.title, message, [
    first,
    {
      text: t('offline.cancelDownload'),
      style: 'destructive',
      onPress: () => downloads.cancel(item.id),
    },
    { text: t('common.back'), style: 'cancel' },
  ]);
}

function askRemove({ item, downloads, t }: Press) {
  Alert.alert(t('offline.downloaded'), undefined, [
    { text: t('common.cancel'), style: 'cancel' },
    {
      text: t('offline.remove'),
      style: 'destructive',
      onPress: () => void downloads.remove(item.id),
    },
  ]);
}

function press(state: DownloadState, on: Press): void {
  const { item, downloads, t } = on;
  switch (state.status) {
    case 'none':
      return downloads.choose(item);
    case 'queued':
      return downloads.cancel(item.id);
    case 'waiting':
      return askWhileRunning(
        on,
        { text: t('offline.downloadNow'), onPress: () => downloads.start(item) },
        t('offline.smallerWaiting'),
      );
    case 'downloading':
      return askWhileRunning(on, {
        text: t('offline.pause'),
        onPress: () => downloads.pause(item.id),
      });
    case 'paused':
      return askWhileRunning(
        on,
        { text: t('offline.resume'), onPress: () => downloads.resume(item.id) },
        t('offline.paused'),
      );
    default:
      return askRemove(on);
  }
}

/** The one download control of a title, wherever it is drawn: idle it starts the
 * download or asks which size to take, while the server makes the smaller one it
 * offers the full one, while it runs it offers to pause, resume or cancel, and
 * once done it asks before removing the file. */
export function useDownloadAction(item: MediaItem): DownloadAction {
  const t = useT();
  const downloads = useDownloads();
  const state = downloads.stateFor(item.id);
  return {
    state,
    offered: state.status !== 'none' || downloads.canDownload(item),
    icon: ICONS[state.status],
    label: labelOf(state, t),
    progress: progressOf(state),
    onPress: () => press(state, { item, downloads, t }),
  };
}
