import { z } from 'zod';
import { TablerIcons } from '../../library/tabler';
import { Desk } from '../../wire';

const Refusal = z.object({ error: z.string() });

/** The module this studio was opened on, or `null` when the command that serves
 *  the page has stopped. */
export async function loadDesk(): Promise<Desk | null> {
  const answer = await fetch('/api/desk').catch(() => null);
  return answer?.ok ? Desk.parse(await answer.json()) : null;
}

/** The Tabler icons, or none at all when they cannot be read. */
export async function loadTabler(): Promise<TablerIcons> {
  const answer = await fetch('/tabler.json').catch(() => null);
  return answer?.ok
    ? TablerIcons.parse(await answer.json())
    : { outline: {}, filled: {}, words: {} };
}

/** Writes the module's `icon.svg`. Resolves why it could not, or `null`. */
export async function saveIcon(svg: string): Promise<string | null> {
  const answer = await fetch('/api/icon', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ svg }),
  }).catch(() => null);
  if (answer?.ok) {
    return null;
  }
  const said = Refusal.safeParse(await answer?.json().catch(() => null));
  return said.data?.error ?? 'the studio has stopped: run kroma icon again';
}
