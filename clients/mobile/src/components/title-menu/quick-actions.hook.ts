import type { SubjectId } from '@kromatv/client/media';
import type { Reaction } from '@kromatv/client/playback';
import { playLabel } from '@kromatv/core';
import type { IconName } from '@kromatv/ui/kit';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useT } from '#mobile/lib/i18n';
import { useMyList } from '#mobile/lib/my-list.hook';
import { usePlay } from '#mobile/lib/play.hook';
import { usePlayShow } from '#mobile/lib/play-show.hook';
import { REACTION_CHOICES } from '#mobile/lib/reaction-choices';
import { useReaction } from '#mobile/lib/reaction.hook';
import { reportRoute } from '#mobile/lib/report-route';
import { useClient } from '#mobile/lib/session';
import { useWatchedMark } from '#mobile/lib/watched.hook';
import { type MenuTitle, type Subject, subjectOf } from './menu-title';

/** One quick action of a title. */
export interface QuickAction {
  id: string;
  label: string;
  icon: IconName;
  run: () => void;
}

/** A title's quick actions in the menu's order: `lead` plays it, `rating` is
 *  the three reactions on a film or a show, each under its own id, and
 *  `reaction` the one the viewer gave, `marks` change what the viewer keeps of
 *  it, and `report` comes last. */
export interface QuickActions {
  lead: QuickAction;
  rating: readonly QuickAction[];
  reaction: Reaction | null;
  marks: readonly QuickAction[];
  report: QuickAction;
}

function useLead(title: MenuTitle): QuickAction {
  const t = useT();
  const { play } = usePlay();
  const playShow = usePlayShow();
  const lead = { id: 'play', icon: 'player-play-filled' } as const;
  if (title.kind === 'movie') {
    return { ...lead, label: t('player.play'), run: () => void play(title.id) };
  }
  if (title.kind === 'show') {
    return { ...lead, label: t('player.play'), run: () => void playShow(title.id) };
  }
  const { item } = title;
  const label = playLabel(t, { item, resume: title.kind === 'resume' });
  return { ...lead, label, run: () => void play(item.id) };
}

function useRating(id: SubjectId): Pick<QuickActions, 'rating' | 'reaction'> {
  const t = useT();
  const { reaction, choose } = useReaction(id);
  const rating = REACTION_CHOICES.map(({ value, label, icon, activeIcon }) => {
    const given = reaction === value;
    return {
      id: value,
      label: t(label),
      icon: given ? activeIcon : icon,
      run: () => choose(given ? null : value),
    };
  });
  return { rating, reaction };
}

function useListAction(id: SubjectId): QuickAction {
  const t = useT();
  const { inList, toggle } = useMyList(id);
  return {
    id: 'list',
    label: t(inList ? 'content.removeFromList' : 'content.addToList'),
    icon: inList ? 'bookmark-off' : 'bookmark',
    run: toggle,
  };
}

function useWatchedAction(id: SubjectId): QuickAction {
  const t = useT();
  const { watched, toggle } = useWatchedMark(id);
  return {
    id: 'watched',
    label: t(watched ? 'content.markUnwatched' : 'content.markWatched'),
    icon: watched ? 'eye-off' : 'eye',
    run: toggle,
  };
}

function useOpenAction(title: MenuTitle): QuickAction | null {
  const t = useT();
  const router = useRouter();
  if (title.kind !== 'resume' && title.kind !== 'episode') {
    return null;
  }
  const { item } = title;
  const showId = title.kind === 'resume' ? item.showId : null;
  if (showId !== null) {
    const run = () => router.push(`/show/${showId}`);
    return {
      id: 'series',
      label: t('content.openShow'),
      icon: 'device-tv',
      run,
    };
  }
  const label = t(title.kind === 'episode' ? 'content.seeDetails' : 'content.moreInfo');
  const run = () => router.push(`/item/${item.id}`);
  return { id: 'info', label, icon: 'info-circle', run };
}

function useForgetAction(title: MenuTitle): QuickAction | null {
  const t = useT();
  const client = useClient();
  const queryClient = useQueryClient();
  if (title.kind !== 'resume') {
    return null;
  }
  const resume = client.query.playback.continueWatching();
  const run = () => {
    void client.playback.forget(title.item.id).then(
      () => queryClient.invalidateQueries({ queryKey: resume.queryKey }),
      () => undefined,
    );
  };
  return {
    id: 'forget',
    label: t('content.removeFromContinue'),
    icon: 'x',
    run,
  };
}

function useReportAction(subject: Subject): QuickAction {
  const t = useT();
  const router = useRouter();
  const run = () => router.push(reportRoute(subject.kind, subject.id, subject.name));
  return { id: 'report', label: t('report.action'), icon: 'flag', run };
}

const present = (action: QuickAction | null): action is QuickAction => action !== null;

/** What a long press offers on a title, as TV's held OK does: play it, rate a
 *  film or a show, keep it on the list or mark it watched, reach its page or
 *  drop it from Continue watching, and report a problem. Each label follows
 *  what the viewer already said of it. */
export function useQuickActions(title: MenuTitle): QuickActions {
  const subject = subjectOf(title);
  const lead = useLead(title);
  const { rating, reaction } = useRating(subject.id);
  const list = useListAction(subject.id);
  const watched = useWatchedAction(subject.id);
  const open = useOpenAction(title);
  const forget = useForgetAction(title);
  const report = useReportAction(subject);
  const page = title.kind === 'movie' || title.kind === 'show';
  return {
    lead,
    rating: page ? rating : [],
    reaction,
    marks: page ? [list, watched] : [open, watched, forget].filter(present),
    report,
  };
}
