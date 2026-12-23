import { createContext, type ReactNode, useContext } from 'react';
import { BARE, type FrostCoat } from './frost-coat-types';

/** Whether what is drawn here already sits on a frost. A second one over it has
 *  only the first to blur, so a surface there keeps its plain fill. */
export const FrostGround = createContext(false);

/** What a surface wearing `coat` draws: grounded by that coat, or by one the
 *  surface itself sits on. */
export function OnFrost({ coat, children }: Readonly<{ coat: FrostCoat; children: ReactNode }>) {
  const grounded = useContext(FrostGround);
  return <FrostGround value={grounded || coat !== BARE}>{children}</FrostGround>;
}
