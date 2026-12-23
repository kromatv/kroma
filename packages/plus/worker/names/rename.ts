import type { Answer, Desk } from '../desk';
import type { Licence } from '../standing';
import { faultOf } from './chosen-name';

const RENAME_WINDOW_SECS = 30 * 24 * 60 * 60;
const MAX_RENAMES = 3;

const refused = (status: 409 | 429, error: string): Answer => ({ status, body: { error } });

async function refusal(desk: Desk, licence: Licence, name: string | null): Promise<Answer | null> {
  const { store, now } = desk;
  const fault = name === null ? null : faultOf(name);
  if (fault) {
    return refused(409, fault);
  }
  if (!(await store.isFree(licence.id, name))) {
    return refused(409, 'name-taken');
  }
  const limit = { what: 'name', since: now - RENAME_WINDOW_SECS, most: MAX_RENAMES } as const;
  const isCounted = await store.countMove(licence.id, now, limit);
  return isCounted ? null : refused(429, 'renamed-too-often');
}

/** Has the server of `licence` go by `name`, or by the name its key gives it for null. Answers
 *  what to tell the server when it may not. */
export async function rename(
  desk: Desk,
  licence: Licence,
  name: string | null,
): Promise<Answer | null> {
  if (licence.name === name) {
    return null;
  }
  const refusing = await refusal(desk, licence, name);
  if (refusing) {
    return refusing;
  }
  const isRenamed = await desk.store.rename(licence.id, name, desk.now);
  return isRenamed ? null : refused(409, 'name-taken');
}
