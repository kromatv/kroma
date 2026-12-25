import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext, type ReactNode, useMemo, useState } from 'react';

interface Picks {
  picked: readonly string[];
  dropped: readonly string[];
  started: readonly string[];
  setPicked: (ids: string[]) => void;
  setDropped: (ids: string[]) => void;
  start: () => void;
  giveUp: (id: string) => void;
}

const Context = createContext<Picks | null>(null);

/** Holds what the owner selected on a step, so that it is still there when
 * they come back to the step. */
export function SetupPicks({ children }: Readonly<{ children: ReactNode }>) {
  const [picked, setPicked] = useState<string[]>([]);
  const [dropped, setDropped] = useState<string[]>([]);
  const [started, setStarted] = useState<string[]>([]);
  const picks = useMemo(
    () => ({
      picked,
      dropped,
      started,
      setPicked,
      setDropped,
      start: () => {
        setStarted((before) => [...before, ...picked]);
        setPicked([]);
        setDropped([]);
      },
      giveUp: (id: string) => setStarted((before) => before.filter((held) => held !== id)),
    }),
    [picked, dropped, started],
  );
  return <Context.Provider value={picks}>{children}</Context.Provider>;
}

/** What the owner selected in this setup. */
export function useSetupPicks(): Picks {
  return useRequiredContext(Context, 'useSetupPicks needs a <SetupPicks> above it');
}
