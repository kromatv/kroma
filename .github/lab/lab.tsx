import { MediaItem } from '@kromatv/client/media';
import { router, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useDownloads } from '#mobile/lib/downloads';
import { useSession } from '#mobile/lib/session';

const HUB = 'http://127.0.0.1:9191';
const SERVER = 'http://127.0.0.1:4040';

/* oxlint-disable */
export function LabDriver(): null {
  const session = useSession();
  const downloads = useDownloads();
  const segments = useSegments();
  const now = useRef<any>(null);
  now.current = { session, downloads, segments };
  useEffect(() => {
    let busy = false;
    let said: unknown = null;
    let token = '';
    const run = async ({ act, to }: any) => {
      const { session: s, downloads: d } = now.current;
      if (act === 'signIn') {
        await s.connect(SERVER);
        const answer = await fetch(`${SERVER}/api/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: 'lab@kroma.lan', password: 'lab-password-1' }),
        });
        const signed = await answer.json();
        token = signed.token;
        s.adopt(SERVER, signed);
      }
      if (act === 'download') {
        const answer = await fetch(`${SERVER}/api/items?limit=50`, { headers: { authorization: `Bearer ${token}` } });
        const items = MediaItem.array().parse(await answer.json());
        for (const item of items) d.start(item);
        said = `asked ${items.length}`;
      }
      if (act === 'go') router.navigate(to);
    };
    const timer = setInterval(() => {
      if (busy) return;
      busy = true;
      const { session: s, downloads: d, segments: at } = now.current;
      fetch(`${HUB}/state`, {
        method: 'POST',
        body: JSON.stringify({
          status: s.status,
          at: at.join('/'),
          said,
          loaded: d.loaded,
          waiting: d.downloading.length + d.queuedItems.length + d.waiting.length,
          entries: d.entries.map((e: any) => ({
            id: e.itemId,
            title: e.item.title,
            uri: e.fileUri,
            size: e.sizeBytes,
            poster: Boolean(e.posterPath),
            subs: (e.subs ?? []).length,
            previews: Boolean(e.storyboard),
          })),
        }),
      })
        .then((answer) => answer.json())
        .then((command) => (command ? run(command) : undefined))
        .catch((error) => {
          said = String(error);
        })
        .finally(() => {
          busy = false;
        });
    }, 400);
    return () => clearInterval(timer);
  }, []);
  return null;
}
