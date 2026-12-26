import { useNetworkState } from 'expo-network';
import { usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useBrandFilm } from '#mobile/lib/brand-film';
import { useServerReachable } from './offline';

const UNPLUGGED_MS = 1000;
const SILENT_MS = 6000;
const QUIET_MS = 30 * 60_000;
const BUSY_PAGES = /^\/(player|trailer|cast|downloads)(\/|$)/;

interface Told {
  at: number;
  over: boolean;
}

const mayTell = (told: Told | null) =>
  told === null || (told.over && Date.now() - told.at >= QUIET_MS);

/** Whether to say that the server is out of reach, and `close` to put it away.
 *  Said once per outage and at most every half hour, after the outage lasted a
 *  moment: less with no network at all, which leaves no doubt. Held back over the
 *  brand film, a player, the remote and the downloads, and taken down when the
 *  server answers. */
export function useOfflineNotice(): { open: boolean; close: () => void } {
  const reachable = useServerReachable();
  const unplugged = useNetworkState().isConnected === false;
  const busy = BUSY_PAGES.test(usePathname());
  const film = useBrandFilm();
  const told = useRef<Told | null>(null);
  const [open, setOpen] = useState(false);
  const due = !reachable && !busy && film.isOver;

  useEffect(() => {
    if (reachable && told.current) {
      told.current = { ...told.current, over: true };
    }
  }, [reachable]);

  useEffect(() => (due ? () => setOpen(false) : undefined), [due]);

  useEffect(() => {
    if (!due || !mayTell(told.current)) {
      return undefined;
    }
    const tell = () => {
      told.current = { at: Date.now(), over: false };
      setOpen(true);
    };
    const timer = setTimeout(tell, unplugged ? UNPLUGGED_MS : SILENT_MS);
    return () => clearTimeout(timer);
  }, [due, unplugged]);

  return { open, close: () => setOpen(false) };
}
