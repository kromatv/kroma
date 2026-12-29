import type { MediaItem } from '@kromatv/client/media';
import { useQueryClient } from '@tanstack/react-query';
import { useDownloads } from '#mobile/lib/downloads';
import { useClient } from '#mobile/lib/session';
import { type DownloadAction, useDownloadAction } from './download-action.hook';

/** `useDownloadAction` for a title the server is still asked for: a press starts
 *  or offers the download once its files are known. */
export function useDownloadOnceWhole(card: MediaItem): DownloadAction {
  const download = useDownloadAction(card);
  const { choose } = useDownloads();
  const { query } = useClient();
  const queryClient = useQueryClient();
  if (download.state.status !== 'none') {
    return download;
  }
  const chooseOnceWhole = async () => {
    const whole = await queryClient.query(query.media.item(card.id)).catch(() => null);
    if (whole) {
      choose(whole);
    }
  };
  return { ...download, offered: true, onPress: () => void chooseOnceWhole() };
}
