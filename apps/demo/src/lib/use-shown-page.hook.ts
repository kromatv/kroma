import { type RefObject, useEffect, useState } from 'react';
import { addressOf } from '#demo/lib/place';

const LOOK_EVERY_MS = 300;

const here = () => `${location.pathname}${location.search}`;

function pageIn(frame: HTMLIFrameElement | null): string | null {
  const page = frame?.contentWindow?.location;
  return page?.protocol.startsWith('http') ? `${page.pathname}${page.search}` : null;
}

/** The address of the page a frame shows, from `first` on. The browser's own address follows
 * it, so that a page of the demo can be sent to somebody. */
export function useShownPage(frame: RefObject<HTMLIFrameElement | null>, first: string): string {
  const [address, setAddress] = useState(() => addressOf(first));

  useEffect(() => {
    const look = () => setAddress((was) => addressOf(pageIn(frame.current) ?? was));
    const timer = setInterval(look, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, [frame]);

  useEffect(() => {
    if (address !== here()) {
      history.replaceState(history.state, '', address);
    }
  }, [address]);

  return address;
}
