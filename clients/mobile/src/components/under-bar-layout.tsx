import type { ReactElement } from 'react';
import { UnderBar, type UnderBarProps } from '#mobile/components/under-bar.component';

/** The `screenLayout` of a stack whose pages stand under the bar. */
export function underBar({ children }: UnderBarProps): ReactElement {
  return <UnderBar>{children}</UnderBar>;
}
