import { useState } from 'react';
import { type Problem, useRename } from './api.gen';

export interface NameDraft {
  typed: string;
  setTyped: (next: string) => void;
  /** Why the last name was not taken. */
  problem: Problem | null;
  busy: boolean;
  /** Sends what is typed, and is missing while that is no other name. */
  save: (() => void) | undefined;
  /** Goes back to the name the server had before anybody chose one. */
  reset: () => void;
}

/** The name an administrator is typing in place of `name`, and what sends it. */
export function useNameDraft(name: string | null, onDone: () => void): NameDraft {
  const [typed, setTyped] = useState(name ?? '');
  const [problem, setProblem] = useState<Problem | null>(null);
  const { run, busy } = useRename();
  const rename = async (next: string | null) => {
    const answered = await run({ name: next });
    const refusal = answered ? (answered.problem ?? null) : 'refused';
    setProblem(refusal);
    if (!refusal) {
      onDone();
    }
  };
  const wanted = typed.trim().toLowerCase();
  const isAnother = wanted !== '' && wanted !== name;
  return {
    typed,
    setTyped,
    problem,
    busy,
    save: isAnother ? () => void rename(wanted) : undefined,
    reset: () => void rename(null),
  };
}
