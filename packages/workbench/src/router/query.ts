import type { WorkbenchLocation } from './location';
import { parseView } from './view';

/** The location a `?story=&view=` query names. */
function locationInQuery(search: string): WorkbenchLocation {
  const params = new URLSearchParams(search);
  return {
    story: params.get('story') ?? undefined,
    view: parseView(params.get('view')),
    shot: params.has('shot'),
  };
}

/** `search` once the workbench has moved to `next`. Every other param is kept,
 * and `workbench` is set: it is how a TV shell decides to show the workbench. */
function queryAt(next: WorkbenchLocation, search: string): string {
  const params = new URLSearchParams(search);
  params.set('workbench', '');
  if (next.story) {
    params.set('story', next.story);
  }
  if (next.view === 'preview') {
    params.delete('view');
  } else if (next.view) {
    params.set('view', next.view);
  }
  return `?${params}`;
}

export { locationInQuery, queryAt };
