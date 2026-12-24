import type { ContinueItem } from '@kromatv/client/media';
import { continueLabel, playLabel, watchNextEntries } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { z } from 'zod';
import type { IconShortcut } from '../../../modules/icon-shortcuts';

const PLAY = 'play:';

const Page = z.enum(['search', 'mylist', 'downloads']);

/** A page a shortcut opens. */
export type ShortcutPage = z.infer<typeof Page>;

/** How the app answers a shortcut: the title it plays and the page it opens. */
export interface ShortcutAnswers {
  play: (itemId: string) => void;
  open: (page: ShortcutPage) => void;
}

function resumeShortcut([newest]: readonly ContinueItem[], t: Translate): IconShortcut[] {
  if (!newest) {
    return [];
  }
  const { item, positionMs } = newest;
  return [
    {
      id: 'resume',
      title: playLabel(t, { item, resume: positionMs !== 0 }),
      subtitle: continueLabel(item).title,
      icon: 'play',
      target: `${PLAY}${item.id}`,
    },
  ];
}

function pageShortcut(page: ShortcutPage, icon: IconShortcut['icon'], title: string): IconShortcut {
  return { id: page, title, subtitle: null, icon, target: page };
}

/** The lines the app's icon offers: the title to go on with, named as its play
 *  button names it, then search, the viewer's list and the downloads. */
export function shortcutList(items: readonly ContinueItem[], t: Translate): IconShortcut[] {
  return [
    ...resumeShortcut(watchNextEntries(items), t),
    pageShortcut('search', 'search', t('nav.search')),
    pageShortcut('mylist', 'bookmark', t('nav.myList')),
    pageShortcut('downloads', 'download', t('offline.downloads')),
  ];
}

/** Answers the target of a pressed shortcut, and nothing for one this version
 *  of the app never set: the system keeps a shortcut across updates. */
export function answerShortcut(target: string, { play, open }: ShortcutAnswers): void {
  if (target.startsWith(PLAY)) {
    play(target.slice(PLAY.length));
    return;
  }
  const page = Page.safeParse(target);
  if (page.success) {
    open(page.data);
  }
}
