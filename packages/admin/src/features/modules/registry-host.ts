import type { StoreRegistry } from '@kromatv/client/modules';

type Address = Pick<StoreRegistry, 'url'> & Partial<Pick<StoreRegistry, 'repository'>>;

const hostOf = (url: string) => (URL.canParse(url) ? new URL(url).host : url);

const pathOf = (url: string) =>
  URL.canParse(url) ? new URL(url).pathname.slice(1).replace(/\.git$/, '') : url;

/** What a registry goes by until the operator names it: the `owner/name` of a
 *  repository, else the host, or the text itself while it is no address yet. */
export function registryName({ url, repository }: Address): string {
  return repository ? pathOf(url) : hostOf(url);
}

/** Where a registry is, short enough for a row: a repository without its
 *  scheme, else the host. */
export function registryPlace({ url, repository }: Address): string {
  return repository ? `${hostOf(url)}/${pathOf(url)}` : hostOf(url);
}
