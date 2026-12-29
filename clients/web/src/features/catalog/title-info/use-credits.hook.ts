import type { TitleEdit } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import {
  type CreditsDraft,
  creditsDraftOf,
} from '#web/features/catalog/title-info/title-credits-draft';
import { crewDraftOf } from '#web/features/catalog/title-info/title-crew-draft';
import { NOTHING_SHOWN, type TitleShown } from '#web/features/catalog/title-info/title-shown';

/** The cast or the crew a form holds: its rows, whether some were written when
 * the form opened, how the rows change and how they go back to the `.nfo` file
 * or the provider. */
export type HeldCredits = Readonly<{
  draft: CreditsDraft;
  wasWritten: boolean;
  onChange: (next: CreditsDraft) => void;
  reset: () => void;
}>;

type Start = Readonly<{ loaded: CreditsDraft; page: CreditsDraft; wasWritten: boolean }>;

const NOBODY = creditsDraftOf(null, []);

function useHeld({ loaded, page, wasWritten }: Start): HeldCredits {
  const [edited, setEdited] = useState<CreditsDraft | null>(null);
  return {
    draft: edited ?? loaded,
    wasWritten,
    onChange: setEdited,
    reset: () => setEdited(wasWritten ? NOBODY : page),
  };
}

type Credited = Pick<TitleEdit, 'cast' | 'crew'>;

const NOTHING_WRITTEN: Credited = { cast: null, crew: null };

/** The cast and the crew of the title a form edits, from what was written
 * about it, or from what its page shows where nothing was. */
export function useCredits(edit: Credited | undefined, page: TitleShown | undefined) {
  const t = useT();
  const written = edit ?? NOTHING_WRITTEN;
  const { cast, crew } = page ?? NOTHING_SHOWN;
  return {
    cast: useHeld({
      loaded: creditsDraftOf(written.cast, cast),
      page: creditsDraftOf(null, cast),
      wasWritten: written.cast !== null,
    }),
    crew: useHeld({
      loaded: crewDraftOf(t, { written: written.crew, shown: crew }),
      page: crewDraftOf(t, { written: null, shown: crew }),
      wasWritten: written.crew !== null,
    }),
  };
}
