import type { HomeArrangement, HomeRows } from '@kromatv/client/admin';
import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';
import { hiddenAfter, type Move, movedBy } from '#admin/shared/arrange/arrange';

interface RowWords {
  icon: IconName;
  label: MessageKey;
  hint: MessageKey;
}

const WORDS: Readonly<Record<string, RowWords>> = {
  'new-episodes': {
    icon: 'device-tv',
    label: 'content.newEpisodes',
    hint: 'admin.homePage.newEpisodesHint',
  },
  'for-you': { icon: 'heart', label: 'content.forYou', hint: 'admin.homePage.forYouHint' },
  because: {
    icon: 'thumb-up',
    label: 'admin.homePage.because',
    hint: 'admin.homePage.becauseHint',
  },
  trending: {
    icon: 'trending-up',
    label: 'content.trending',
    hint: 'admin.homePage.trendingHint',
  },
  genre: { icon: 'masks-theater', label: 'admin.homePage.genre', hint: 'admin.homePage.genreHint' },
  spotlight: {
    icon: 'star',
    label: 'content.spotlight',
    hint: 'admin.homePage.spotlightHint',
  },
  recent: { icon: 'movie', label: 'content.recentMovies', hint: 'admin.homePage.recentHint' },
  person: { icon: 'user-star', label: 'admin.homePage.person', hint: 'admin.homePage.personHint' },
  themed: { icon: 'confetti', label: 'admin.homePage.themed', hint: 'admin.homePage.themedHint' },
  'recent-shows': {
    icon: 'device-tv-old',
    label: 'content.recentShows',
    hint: 'admin.homePage.recentShowsHint',
  },
  'my-list': { icon: 'bookmark', label: 'nav.myList', hint: 'admin.homePage.myListHint' },
  ai: { icon: 'sparkles', label: 'admin.homePage.ai', hint: 'admin.homePage.aiHint' },
  curated: { icon: 'stack-2', label: 'admin.homePage.curated', hint: 'admin.homePage.curatedHint' },
  module: { icon: 'apps', label: 'admin.homePage.module', hint: 'admin.homePage.moduleHint' },
  acclaimed: {
    icon: 'award',
    label: 'content.acclaimed',
    hint: 'admin.homePage.acclaimedHint',
  },
  quick: { icon: 'clock', label: 'content.quickWatch', hint: 'admin.homePage.quickHint' },
  'watch-again': {
    icon: 'repeat',
    label: 'content.watchAgain',
    hint: 'admin.homePage.watchAgainHint',
  },
};

/** One kind of row as the page lists it. */
export interface ListedRow extends RowWords {
  kind: string;
  shown: boolean;
}

/** The kinds in the order the admin put them, then the others as the server
 *  writes them. */
function kindsOf({ kinds, order }: HomeRows): string[] {
  return [...order, ...kinds.filter((kind) => !order.includes(kind))];
}

/** The rows the page lists: a kind this app has no words for is left out. */
export function listedRows(rows: HomeRows): ListedRow[] {
  return kindsOf(rows).flatMap((kind) => {
    const words = WORDS[kind];
    return words ? [{ kind, shown: !rows.hidden.includes(kind), ...words }] : [];
  });
}

/** The arrangement once the listed row at `move.from` moved: from then on the
 *  whole order is the admin's. */
export function withMoved(rows: HomeRows, move: Move): HomeArrangement {
  const listed = listedRows(rows).map((row) => row.kind);
  const unlisted = kindsOf(rows).filter((kind) => !listed.includes(kind));
  return { order: [...movedBy(listed, move), ...unlisted], hidden: rows.hidden };
}

/** The arrangement once `id` is shown or hidden, the order left as it was. */
export function withShown(
  rows: HomeRows,
  change: Readonly<{ id: string; shown: boolean }>,
): HomeArrangement {
  return { order: rows.order, hidden: hiddenAfter(rows.hidden, change) };
}

/** The arrangement with the order the server learns, or, when `isAutomatic`
 *  says no, the one the page lists now. */
export function withAutomatic(
  rows: HomeRows,
  { isAutomatic }: Readonly<{ isAutomatic: boolean }>,
): HomeArrangement {
  return { order: isAutomatic ? [] : kindsOf(rows), hidden: rows.hidden };
}
