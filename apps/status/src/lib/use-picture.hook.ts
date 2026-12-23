import { useEffect, useState } from 'react';
import type { Picture } from '#status/lib/picture';
import { feedReader } from '#status/lib/read-feeds';

const EVERY_MS = 60_000;

/** How KROMA is, read again every minute while someone looks. Null until the first answer. */
export function usePicture(): Picture | null {
  const [read] = useState(feedReader);
  const [picture, setPicture] = useState<Picture | null>(null);
  useEffect(() => {
    const look = () => {
      if (!document.hidden) {
        void read().then(setPicture);
      }
    };
    look();
    const timer = setInterval(look, EVERY_MS);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [read]);
  return picture;
}
