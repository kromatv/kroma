import { site } from '@kromatv/site-meta';

/** Where a guide for module authors is read, by its file in `docs/modules`. */
export function guide(file: string): string {
  return `${site.repo}/blob/main/docs/modules/${file}`;
}

/** Where the whole example module is read and copied. */
export const EXAMPLE_SOURCE = `${site.repo}/tree/main/packages/cli/examples/tonight`;
