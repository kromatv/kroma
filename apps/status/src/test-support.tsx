import type { ServedFeed } from '@kromatv/status-watch/feed';
import { SERVICES, type ServiceId } from '@kromatv/status-watch/services';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { LanguageContext, languageOf } from '#status/lib/language.context';
import type { Picture, ServicePicture } from '#status/lib/picture';
import type { Lang } from '#status/lib/words';

/** Noon of 23 December 2026, wherever the test runs. */
export const NOON = new Date(2026, 11, 23, 12).getTime() / 1000;

/** A feed whose watcher looked a moment ago, for an hour, and found every service well. */
export function servedFeed(change: Partial<ServedFeed> = {}): ServedFeed {
  return {
    watcher: 'edge',
    now: NOON,
    checkedAt: NOON - 20,
    services: Object.fromEntries(SERVICES.map(({ id }) => [id, NOON - 3600])),
    doubts: {},
    incidents: [],
    pauses: [],
    ...change,
  };
}

/** One service that was well for the last ten days. */
export function serviceSeen(change: Partial<ServicePicture> = {}): ServicePicture {
  return {
    id: 'relay',
    plan: 'plus',
    state: 'well',
    watched: [{ from: NOON - 10 * 86_400, to: NOON }],
    downs: [],
    ...change,
  };
}

/** What the page draws when each of these services is all there is. */
export const pictureWith = (...services: ServicePicture[]): Picture => ({
  now: NOON,
  checkedAt: NOON,
  services,
});

export const downSince = (id: ServiceId, from: number): ServicePicture =>
  serviceSeen({ id, state: 'down', downs: [{ from, to: NOON }] });

/** Renders a part of the page in one language. */
export function renderIn(lang: Lang, part: ReactNode) {
  const language = languageOf(lang);
  return render(<LanguageContext value={language}>{part}</LanguageContext>);
}
