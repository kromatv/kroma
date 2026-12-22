import type { RequestKind, SearchScope } from '@kromatv/client/requests';
import { useCap } from '@kromatv/module-sdk';
import { useState } from 'react';
import { useTitleSearch } from './use-title-search.hook';

/** The search behind a button of a title: a press opens the results, closing
 *  them forgets the search. `results` is what the dialog takes. */
export function useSearchDialog(kind: RequestKind, tmdbId: number) {
  const { state, run, grab, reset } = useTitleSearch(kind, tmdbId);
  const [opened, setOpened] = useState(false);
  const library = useCap('library.manage');
  const requests = useCap('requests.manage');
  const settings = useCap('settings.manage');

  const open = (scope: SearchScope) => {
    setOpened(true);
    run(scope);
  };

  const onClose = () => {
    reset();
    setOpened(false);
  };

  const canGrab = library || requests || settings;
  return { opened, open, busy: state.busy, results: { state, canGrab, onGrab: grab, onClose } };
}
