import type { ReactNode } from 'react';
import { CastCtx } from './cast-context';
import { type CastSessionOptions, useCastSession } from './cast-session.hook';

export interface CastProviderProps extends CastSessionOptions {
  children: ReactNode;
}

/** Shares one cast session with every screen under it: a button on a page, the
 *  bar above the tabs and the full remote are three views of the same one. */
export function CastProvider({ children, ...options }: Readonly<CastProviderProps>) {
  const session = useCastSession(options);
  return <CastCtx value={session}>{children}</CastCtx>;
}

export type { Cast, CastFailure, CastRowKey, CastRowState } from './cast-context';
export { castRowDetail, castRowState, useCast } from './cast-context';
