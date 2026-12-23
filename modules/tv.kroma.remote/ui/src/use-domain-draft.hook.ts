import { useState } from 'react';
import { type Problem, useAttach } from './api.gen';
import { useAsked } from './use-asked.hook';

export interface DomainDraft {
  typed: string;
  setTyped: (next: string) => void;
  /** What is typed, as a record would name it. */
  wanted: string;
  /** Why the last domain was not taken. */
  problem?: Problem | null;
  busy: boolean;
  /** Sends what is typed, once there is something. */
  save: () => void;
}

/** The domain an administrator is typing, and what attaches it. */
export function useDomainDraft(onDone: () => void): DomainDraft {
  const [typed, setTyped] = useState('');
  const { problem, tell } = useAsked(onDone);
  const { run, busy } = useAttach();
  const wanted = typed.trim().toLowerCase();
  return {
    typed,
    setTyped,
    wanted,
    problem,
    busy,
    save: () => {
      if (wanted) {
        void tell(run({ domain: wanted }));
      }
    },
  };
}
