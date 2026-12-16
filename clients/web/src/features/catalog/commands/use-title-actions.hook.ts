import type { SubjectId } from '@kromatv/client/media';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import type { IconName } from '@kromatv/ui/kit';
import type { CommandActionDef } from '#web/shared/lib/commands/command-menu';
import { useMyList } from '#web/shared/lib/providers/mylist';
import { useNotInterested } from '#web/shared/lib/providers/reactions';
import { useWatched } from '#web/shared/lib/providers/watched';

interface Copy {
  label: MessageKey;
  icon: IconName;
  done: MessageKey;
}

interface Toggle {
  off: Copy;
  on: Copy;
}

const LIST: Toggle = {
  off: { label: 'content.addToList', icon: 'bookmark', done: 'content.addedToList' },
  on: { label: 'content.removeFromList', icon: 'bookmark-off', done: 'content.removedFromList' },
};

const WATCHED: Toggle = {
  off: { label: 'content.markWatched', icon: 'eye', done: 'content.markedWatched' },
  on: { label: 'content.markUnwatched', icon: 'eye-off', done: 'content.markedUnwatched' },
};

const REFUSED: Toggle = {
  off: { label: 'content.notInterested', icon: 'thumb-down', done: 'content.markedNotInterested' },
  on: { label: 'content.interestedAgain', icon: 'thumb-up', done: 'content.markedInterestedAgain' },
};

/** What the command menu can do to a title, as rows of their own or in a row's `actions`. */
export function useTitleActions(): Record<
  'list' | 'watched' | 'notInterested',
  (id: SubjectId) => CommandActionDef
> {
  const t = useT();
  const myList = useMyList();
  const seen = useWatched();
  const refused = useNotInterested();
  const action = (copy: Copy, run: () => void): CommandActionDef => ({
    label: t(copy.label),
    icon: copy.icon,
    done: t(copy.done),
    run,
  });

  return {
    list: (id) => action(myList.inList(id) ? LIST.on : LIST.off, () => myList.toggle(id)),
    watched: (id) =>
      action(seen.isWatched(id) ? WATCHED.on : WATCHED.off, () => seen.toggleWatched(id)),
    notInterested: (id) =>
      action(refused.isNotInterested(id) ? REFUSED.on : REFUSED.off, () => refused.toggle(id)),
  };
}
