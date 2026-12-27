import type { KromaClient } from '@kromatv/client';
import { MediaItem } from '@kromatv/client/media';
import { useEffect } from 'react';
import { useDownloads } from '#mobile/lib/downloads';
import item from './lab-item.json';

const nothing: unknown = new Proxy(() => undefined, {
  get: (_target, key) => (key === 'then' ? undefined : nothing),
  apply: () => Promise.reject(new Error('lab')),
});

const over = (known: Record<string, unknown>) =>
  new Proxy(known, { get: (target, key) => (key in target ? target[String(key)] : key === 'then' ? undefined : nothing) });

export const LAB = over({
  authHeaders: () => ({}),
  media: over({
    downloadUrl: () => 'http://127.0.0.1:9191/remux.mp4',
    download: over({ prepare: async () => ({ status: 'ready', bytes: 663342 }) }),
    artwork: over({ posterFor: () => null, backdropFor: () => null }),
  }),
}) as unknown as KromaClient;

export function LabDownload() {
  const { start } = useDownloads();
  useEffect(() => {
    const timer = setTimeout(() => start(MediaItem.parse(item)), 15_000);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
