import { appLink, pageBehind } from '@kromatv/site-meta';

/** The page of a server at `address`, itself or behind a link to the app. Null
 *  when it is not an address, or hides its host behind a name and password. */
export function serverPage(address: string): URL | null {
  return pageBehind(address) ?? pageBehind(appLink(address));
}
