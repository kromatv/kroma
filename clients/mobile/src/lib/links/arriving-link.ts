import { pageBehind, site } from '@kromatv/site-meta';
import { invitationLink } from '#mobile/lib/invitation';
import { filmNamed, holdFilm } from './held-film';
import { holdLink } from './held-link';
import { serverPage } from './server-page';

interface Arrival {
  path: string;
  initial: boolean;
}

const OWN_SCHEME = /^kroma:\/{2,3}(open|join)\/?\?(.*)$/i;

function pageInOwnScheme(link: string): URL | null {
  const [, place, query] = OWN_SCHEME.exec(link) ?? [];
  if (!place) {
    return null;
  }
  const asked = new URLSearchParams(query);
  return place.toLowerCase() === 'join'
    ? serverPage(invitationLink(asked.get('server') ?? '', asked.get('invite') ?? ''))
    : serverPage(asked.get('page') ?? '');
}

/** The server's page `link` leads to, for a link on KROMA's own address, or one
 *  that address or a server's invitation page hands to the app. Null for any
 *  other. */
export function linkedPage(link: string): URL | null {
  return pageBehind(link) ?? pageInOwnScheme(link);
}

function onAppAddress(link: string): boolean {
  return link.toLowerCase().startsWith(site.openUrl);
}

function holding(path: string): (() => void) | null {
  const film = filmNamed(path);
  if (film) {
    return () => holdFilm(film);
  }
  const page = linkedPage(path);
  if (page) {
    return () => holdLink({ page, approved: false });
  }
  return onAppAddress(path) ? () => undefined : null;
}

function createArrivals() {
  let launched = false;
  return ({ path, initial }: Arrival): string | null => {
    // The system names the link that opened the app again when the root is mounted again.
    const again = initial && launched;
    launched ||= initial;
    const hold = holding(path);
    if (!hold) {
      return path;
    }
    if (!again) {
      hold();
    }
    return initial ? '/' : null;
  };
}

/** What the router does with a link the system opens the app for. One that
 *  leads to a server's page is held, and the router goes nowhere: a stranger
 *  may have written it, so the app asks before it calls that server. So is a
 *  downloaded film opened in Files, until the downloads are read. */
export const redirectSystemPath = createArrivals();
