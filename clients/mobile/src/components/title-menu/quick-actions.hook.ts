import type { ButtonProps } from '@expo/ui/swift-ui';
import type { HeldTitle } from '@kromatv/app';
import type { MediaItem, ShowId, SubjectId } from '@kromatv/client/media';
import type { ReportSubjectKind } from '@kromatv/client/reports';
import type { Translate } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useT } from '#mobile/lib/i18n';
import { useMyList } from '#mobile/lib/my-list.hook';
import { usePlay } from '#mobile/lib/play.hook';
import { REACTION_CHOICES } from '#mobile/lib/reaction-choices';
import { useReaction } from '#mobile/lib/reaction.hook';
import { reportRoute } from '#mobile/lib/report-route';
import { useClient } from '#mobile/lib/session';
import { useWatchedMark } from '#mobile/lib/watched.hook';

/** What a long press names on the phone: a tile of the app's shared rows, or
 *  an episode on its show's page. */
export type MenuTitle = HeldTitle | { kind: 'episode'; item: MediaItem };

/** One quick action: `icon` draws it in the app, `symbol` in the system's
 *  menu, and `on` marks a choice the viewer already made. */
export interface QuickAction {
  id: string;
  label: string;
  icon: IconName;
  symbol: NonNullable<ButtonProps['systemImage']>;
  on: boolean;
  run: () => void;
}

/** A title's quick actions in the menu's order: `lead` plays it, `rating` is
 *  the three reactions on a film or a show, `marks` change what the viewer
 *  keeps of it, and `report` comes last. */
export interface QuickActions {
  name: string;
  lead: QuickAction;
  rating: readonly QuickAction[];
  marks: readonly QuickAction[];
  report: QuickAction;
}

interface Subject {
  id: SubjectId;
  name: string;
  kind: ReportSubjectKind;
}

function subjectOf(title: MenuTitle): Subject {
  if (title.kind === 'movie' || title.kind === 'show') {
    return { id: title.id, name: title.name, kind: title.kind };
  }
  const { item } = title;
  const kind = item.kind === 'episode' ? 'episode' : 'movie';
  return { id: item.id, name: item.metadata?.title ?? item.title, kind };
}

const PLAY = { plain: 'player.play', episode: 'player.playEpisode' } as const;
const RESUME = { plain: 'player.resume', episode: 'player.resumeEpisode' } as const;

function startLabel(t: Translate, item: MediaItem, keys: typeof PLAY | typeof RESUME): string {
  if (item.season === null || item.episode === null) {
    return t(keys.plain);
  }
  return t(keys.episode, { season: item.season, episode: item.episode });
}

function usePlayShow(): (id: ShowId) => void {
  const client = useClient();
  const queryClient = useQueryClient();
  const { play } = usePlay();
  return (id) => {
    void queryClient.query(client.query.playback.upNext(id)).then(
      (next) => (next ? play(next.item.id) : undefined),
      () => undefined,
    );
  };
}

function useLead(title: MenuTitle): QuickAction {
  const t = useT();
  const { play } = usePlay();
  const playShow = usePlayShow();
  const lead = { id: 'play', icon: 'player-play-filled', symbol: 'play.fill', on: false } as const;
  if (title.kind === 'movie') {
    return { ...lead, label: t('player.play'), run: () => void play(title.id) };
  }
  if (title.kind === 'show') {
    return { ...lead, label: t('player.play'), run: () => playShow(title.id) };
  }
  const { item } = title;
  const label = startLabel(t, item, title.kind === 'resume' ? RESUME : PLAY);
  return { ...lead, label, run: () => void play(item.id) };
}

function useRating(id: SubjectId): QuickAction[] {
  const t = useT();
  const { reaction, choose } = useReaction(id);
  return REACTION_CHOICES.map((choice) => {
    const on = reaction === choice.value;
    return {
      id: choice.value,
      label: t(choice.label),
      icon: on ? choice.activeIcon : choice.icon,
      symbol: on ? choice.activeSymbol : choice.symbol,
      on,
      run: () => choose(on ? null : choice.value),
    };
  });
}

function useListAction(id: SubjectId): QuickAction {
  const t = useT();
  const { inList, toggle } = useMyList(id);
  return {
    id: 'list',
    label: t(inList ? 'content.removeFromList' : 'content.addToList'),
    icon: inList ? 'bookmark-off' : 'bookmark',
    symbol: inList ? 'bookmark.slash' : 'bookmark',
    on: inList,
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
    symbol: watched ? 'eye.slash' : 'eye',
    on: watched,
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
      symbol: 'tv',
      on: false,
      run,
    };
  }
  const label = t(title.kind === 'episode' ? 'content.seeDetails' : 'content.moreInfo');
  const run = () => router.push(`/item/${item.id}`);
  return { id: 'info', label, icon: 'info-circle', symbol: 'info.circle', on: false, run };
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
    symbol: 'xmark',
    on: false,
    run,
  };
}

function useReportAction(subject: Subject): QuickAction {
  const t = useT();
  const router = useRouter();
  const run = () => router.push(reportRoute(subject.kind, subject.id, subject.name));
  return { id: 'report', label: t('report.action'), icon: 'flag', symbol: 'flag', on: false, run };
}

const present = (action: QuickAction | null): action is QuickAction => action !== null;

/** What a long press offers on a title, as TV's held OK does: play it, rate a
 *  film or a show, keep it on the list or mark it watched, reach its page or
 *  drop it from Continue watching, and report a problem. Each label follows
 *  what the viewer already said of it. */
export function useQuickActions(title: MenuTitle): QuickActions {
  const subject = subjectOf(title);
  const lead = useLead(title);
  const rating = useRating(subject.id);
  const list = useListAction(subject.id);
  const watched = useWatchedAction(subject.id);
  const open = useOpenAction(title);
  const forget = useForgetAction(title);
  const report = useReportAction(subject);
  const page = title.kind === 'movie' || title.kind === 'show';
  return {
    name: subject.name,
    lead,
    rating: page ? rating : [],
    marks: page ? [list, watched] : [open, watched, forget].filter(present),
    report,
  };
}
