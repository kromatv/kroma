import { useState } from 'react';
import type { Note } from '#mobile/components/profile/profile-note.component';

export interface Saving {
  busy: boolean;
  note: Note;
  setNote: (note: Note) => void;
  run: (save: () => Promise<Note>) => Promise<void>;
}

/** One save of the profile at a time, and the note its end leaves under it. */
export function useSaving(): Saving {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);

  const run = async (save: () => Promise<Note>) => {
    setBusy(true);
    setNote(null);
    setNote(await save());
    setBusy(false);
  };

  return { busy, note, setNote, run };
}
