import { site } from '@kromatv/site-meta';

const SDK_RELEASE = 'v0.1.40';

/** Where a guide for module authors is read, by its file in `docs/modules`, as
 *  it stood at the release of the SDK this page is written for. */
export function guide(file: string): string {
  return `${site.repo}/blob/${SDK_RELEASE}/docs/modules/${file}`;
}

/** Where the whole example module is read and copied. */
export const EXAMPLE_SOURCE = `${site.repo}/tree/main/packages/cli/examples/tonight`;

/** Where one of the smaller example modules is read and copied. */
export function smallSource(name: string): string {
  return `${site.repo}/tree/main/packages/cli/examples/${name}`;
}

/** The list a catalog joins to be offered on every server. */
export const COMMUNITY_LIST = `${site.repo}/blob/main/apps/modules/community.json`;
