import type { WorkbenchLocation } from './location';
import { locationInQuery } from './query';
import { parseView, viewPath } from './view';

type Address = Pick<Location, 'pathname' | 'search' | 'hash'>;

function segmentsUnder(prefix: string, pathname: string): string[] {
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length) : '';
  return rest.split('/').filter(Boolean);
}

/** The location an address names: a story under `story/`, or an article as the
 * one segment at the root. Any other path, and a root one with a `?story=`,
 * was written by something else and is read from its query. */
function locationInPath(prefix: string, { pathname, search, hash }: Address): WorkbenchLocation {
  const [head, name, view] = segmentsUnder(prefix, pathname);
  const params = new URLSearchParams(search);
  const shot = params.has('shot');
  const section = decodeURIComponent(hash.replace(/^#/, '')) || undefined;
  if (head === 'story' && name) {
    return { story: decodeURIComponent(name), view: parseView(view), shot };
  }
  if (head && head !== 'story' && !name && !params.has('story')) {
    return { page: decodeURIComponent(head), section, shot };
  }
  return locationInQuery(search);
}

/** The address of a location, or null while it names neither a story nor an
 * article. The query string is carried along. */
function pathAt(prefix: string, at: WorkbenchLocation, search: string): string | null {
  if (at.page) {
    const fragment = at.section ? `#${encodeURIComponent(at.section)}` : '';
    return `${prefix}${encodeURIComponent(at.page)}${search}${fragment}`;
  }
  if (!at.story) {
    return null;
  }
  const story = `${prefix}story/${encodeURIComponent(at.story)}`;
  const view = viewPath(at.view);
  return view ? `${story}/${view}${search}` : `${story}${search}`;
}

export { locationInPath, pathAt };
