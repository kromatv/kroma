import type { ReactElement } from 'react';
import { FailureBoundary } from '#mobile/components/failure-boundary.component';
import { TroublePage } from '#mobile/components/trouble.component';
import { UnderBar, type UnderBarProps } from '#mobile/components/under-bar.component';

/** The `screenLayout` of a navigator whose pages stand under no bar of its own. */
export function guarded({ children }: UnderBarProps): ReactElement {
  return <FailureBoundary as={TroublePage}>{children}</FailureBoundary>;
}

/** The `screenLayout` of a stack whose pages stand under the bar. */
export function underBar({ children }: UnderBarProps): ReactElement {
  return <UnderBar>{guarded({ children })}</UnderBar>;
}
