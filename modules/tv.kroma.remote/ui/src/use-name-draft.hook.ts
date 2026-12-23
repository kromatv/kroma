import { useState } from 'react';
import { type Problem, useRename } from './api.gen';
import { useAsked } from './use-asked.hook';

/** What the owner of a server chose for it to be reached by, if they chose. */
export type ChosenName = string | null | undefined;

export interface NameDraft {
  typed: string;
  setTyped: (next: string) => void;
  /** Why the last name was not taken. */
  problem?: Problem | null;
  busy: boolean;
  /** Whether what is typed is another name than the server has. */
  isAnother: boolean;
  /** Sends what is typed, once it is another name. */
  save: () => void;
  /** Goes back to the name the server had before anybody chose one. */
  reset: () => void;
}

/** The name an administrator is typing in place of `name`, and what sends it. */
export function useNameDraft(name: ChosenName, onDone: () => void): NameDraft {
  const [typed, setTyped] = useState(name ?? '');
  const { problem, tell } = useAsked(onDone);
  const { run, busy } = useRename();
  const rename = (next: string | null) => void tell(run({ name: next }));
  const wanted = typed.trim().toLowerCase();
  const isAnother = wanted !== '' && wanted !== name;
  return {
    typed,
    setTyped,
    problem,
    busy,
    isAnother,
    save: () => {
      if (isAnother) {
        rename(wanted);
      }
    },
    reset: () => rename(null),
  };
}
