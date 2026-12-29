import { i18n } from '@kromatv/core';
import { type ComponentType, createElement, lazy, useState } from 'react';
import { orStartAgain } from '#web/shared/lib/device/start-again';

interface PageCode<Props> {
  waiting: ComponentType<Props>;
  fetched?: ComponentType<Props>;
}

const fetches = new WeakMap<object, () => Promise<void>>();

function useDrawn<Props>(code: PageCode<Props>): ComponentType<Props> {
  const [drawn] = useState(() => code.fetched ?? code.waiting);
  return drawn;
}

/** React's `lazy` as a module bundle gets it from the host. What
 *  {@link fetchPageCode} fetched is drawn at once, with no loading state. Code
 *  that an update of the module replaced starts the app again. */
export function lazyInModule<Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>,
): ComponentType<Props> {
  const fetchCode = i18n.withWords(load);
  const code: PageCode<Props> = { waiting: lazy(() => fetchCode().catch(orStartAgain)) };
  const Page = (props: Props) => createElement(useDrawn(code), props);
  fetches.set(Page, async () => {
    code.fetched = (await fetchCode()).default;
  });
  return Page;
}

/** Fetches the code of a page a module made with `lazy`, ahead of drawing it. A
 *  page that cannot be fetched is left to whoever opens it. */
export async function fetchPageCode(page: object): Promise<void> {
  await fetches
    .get(page)?.()
    .catch(() => undefined);
}
