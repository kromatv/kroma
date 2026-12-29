import { useEffect, useState } from 'react';
import { takeTurn } from './clip-turn';

/** Whether this is the clip that plays, asked for while `wanted`. */
export function useClipTurn({ wanted }: Readonly<{ wanted: boolean }>): boolean {
  const [mine, setMine] = useState(false);
  useEffect(() => (wanted ? takeTurn(setMine) : undefined), [wanted]);
  return mine;
}
