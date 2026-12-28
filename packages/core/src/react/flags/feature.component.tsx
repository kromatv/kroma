import type { FlagKey } from '@kromatv/client/flags';
import type { ReactNode } from 'react';
import { useFlag } from './flags';

export interface FeatureProps {
  flag: FlagKey;
  children: ReactNode;
  /** Drawn for an account without the feature. Nothing by default. */
  fallback?: ReactNode;
}

/** What only an account with the feature sees. */
export function Feature({ flag, children, fallback = null }: Readonly<FeatureProps>): ReactNode {
  return useFlag(flag) ? children : fallback;
}
