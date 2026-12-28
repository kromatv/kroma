/** The three parts of KROMA the demo shows. */
export const CLIENTS = ['tv', 'web', 'admin'] as const;
export type Client = (typeof CLIENTS)[number];

const TV_PAGE = '/tv/';

const isUnder = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

/** The part of the demo an address leads to. */
export function clientOf(path: string): Client {
  if (isUnder(path, '/tv')) {
    return 'tv';
  }
  return isUnder(path, '/admin') ? 'admin' : 'web';
}

/** The page of the server an address of the demo shows. It is always one of the demo's own. */
export function pageOf(address: string): string {
  const { pathname, search } = new URL(address, 'https://demo');
  const path = pathname.replace(/^\/+/, '/');
  if (clientOf(path) === 'tv') {
    return TV_PAGE;
  }
  return path === '/web' ? '/' : `${path}${search}`;
}

/** The address of the demo that shows a page of the server. */
export function addressOf(page: string): string {
  if (page.startsWith(TV_PAGE)) {
    return '/tv';
  }
  return page === '/' ? '/web' : page;
}

/** Where a part of the demo begins. */
export const HOME: Readonly<Record<Client, string>> = { tv: TV_PAGE, web: '/', admin: '/admin' };
