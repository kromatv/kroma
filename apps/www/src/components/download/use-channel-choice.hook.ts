import { useSyncExternalStore } from 'react';
import { channelFromSearch, type DownloadChannel } from '#site/lib/download-channel';

const CHANGED = 'kroma:download-channel';

const subscribe = (notify: () => void) => {
  globalThis.addEventListener('popstate', notify);
  globalThis.addEventListener(CHANGED, notify);
  return () => {
    globalThis.removeEventListener('popstate', notify);
    globalThis.removeEventListener(CHANGED, notify);
  };
};
const clientChannel = (): DownloadChannel => channelFromSearch(globalThis.location.search);
const serverChannel = (): DownloadChannel => 'stable';

const choose = (next: DownloadChannel) => {
  const url = new URL(globalThis.location.href);
  if (next === 'canary') {
    url.searchParams.set('channel', 'canary');
  } else {
    url.searchParams.delete('channel');
  }
  globalThis.history.replaceState(globalThis.history.state, '', url);
  globalThis.dispatchEvent(new Event(CHANGED));
};

/**
 * Which channel the page hands over. Stable during the prerender and the first
 * paint, then whatever `?channel=` asks for: the page is built once for every
 * reader, so the query can only be read after mount.
 */
export function useDownloadChannelChoice() {
  const channel = useSyncExternalStore(subscribe, clientChannel, serverChannel);
  return { channel, choose };
}
