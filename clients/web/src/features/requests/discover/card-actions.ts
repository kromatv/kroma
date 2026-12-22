import type { Translate } from '@kromatv/i18n';
import type { PosterAction } from '#web/shared/ui/posters/poster-action-bar.component';

interface CardRequest {
  sending: boolean;
  send: () => void;
}

export interface CardMarks {
  listed: boolean;
  seen: boolean;
  toggleListed: () => void;
  toggleSeen: () => void;
}

interface CardOffer {
  request: CardRequest | null;
  marks: CardMarks | null;
}

function requestAction(t: Translate, { sending, send }: CardRequest): PosterAction {
  return {
    key: 'request',
    icon: 'download',
    label: t('discover.request'),
    disabled: sending,
    onSelect: send,
  };
}

function listAction(t: Translate, { listed, toggleListed }: CardMarks): PosterAction {
  return {
    key: 'list',
    icon: listed ? 'bookmark-filled' : 'bookmark',
    label: t(listed ? 'content.removeFromList' : 'content.addToList'),
    active: listed,
    onSelect: toggleListed,
  };
}

function watchedAction(t: Translate, { seen, toggleSeen }: CardMarks): PosterAction {
  return {
    key: 'watched',
    icon: 'eye',
    label: t(seen ? 'content.markUnwatched' : 'content.markWatched'),
    active: seen,
    onSelect: toggleSeen,
  };
}

/** What the discs of a discover card do, `request` first. A null part offers nothing. */
export function cardActions(t: Translate, { request, marks }: CardOffer): PosterAction[] {
  return [
    ...(request ? [requestAction(t, request)] : []),
    ...(marks ? [listAction(t, marks), watchedAction(t, marks)] : []),
  ];
}
