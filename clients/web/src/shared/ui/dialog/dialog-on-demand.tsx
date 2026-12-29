import { i18n } from '@kromatv/core';
import { type ComponentType, lazy, Suspense } from 'react';
import { type Callable, createCallable, type PropsWithCall } from 'react-call';

/** What the component of a dialog receives: what the caller passed, and the
 * `call` it answers with `call.end(...)`. */
export type DialogProps<Props, Answer = void> = PropsWithCall<Props, Answer, object>;

/** A dialog whose code is fetched the first time it is opened. `load` imports
 * the component that draws it; mount and call the result like any other
 * callable. */
export function dialogOnDemand<Props extends object, Answer = void>(
  load: () => Promise<ComponentType<DialogProps<Props, Answer>>>,
): Callable<Props, Answer, object> {
  const Panel = lazy(i18n.withWords(async () => ({ default: await load() })));
  return createCallable<Props, Answer, object>((props) => (
    <Suspense fallback={null}>
      <Panel {...props} />
    </Suspense>
  ));
}
