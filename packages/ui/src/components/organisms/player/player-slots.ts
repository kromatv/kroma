import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { DEFAULT_SUB_APPEARANCE } from './lib/subtitle-appearance';
import {
  Actions,
  Elsewhere,
  Media,
  Panel,
  Subtitle,
  Title,
  Warning,
} from './player-faces.component';
import {
  Credits,
  OnScreen,
  type PlayerCreditsProps,
  type PlayerOnScreenProps,
  type PlayerPostPlayProps,
  type PlayerReportProps,
  type PlayerResumeProps,
  type PlayerSkipIntroProps,
  type PlayerSubtitlesProps,
  type PlayerTransportProps,
  type PlayerUpNextProps,
  PostPlay,
  Report,
  Resume,
  SkipIntro,
  Subtitles,
  Transport,
  UpNext,
} from './player-settings.component';

type Face = 'media' | 'actions' | 'panel' | 'elsewhere' | 'title' | 'subtitle' | 'warning';

interface SlotSettings {
  transport: PlayerTransportProps;
  upNext: PlayerUpNextProps;
  credits: PlayerCreditsProps;
  postPlay: PlayerPostPlayProps;
  subtitles: PlayerSubtitlesProps;
  onScreen: PlayerOnScreenProps;
  skipIntro?: PlayerSkipIntroProps;
  resume?: PlayerResumeProps;
  report?: PlayerReportProps;
}

export interface PlayerSlots extends Record<Face, ReactNode>, SlotSettings {
  rest: ReactNode[];
}

const FACES = new Map<unknown, Face>([
  [Media, 'media'],
  [Actions, 'actions'],
  [Panel, 'panel'],
  [Elsewhere, 'elsewhere'],
  [Title, 'title'],
  [Subtitle, 'subtitle'],
  [Warning, 'warning'],
]);

const SETTINGS = new Map<unknown, keyof SlotSettings>([
  [Transport, 'transport'],
  [UpNext, 'upNext'],
  [Credits, 'credits'],
  [PostPlay, 'postPlay'],
  [SkipIntro, 'skipIntro'],
  [Resume, 'resume'],
  [Subtitles, 'subtitles'],
  [Report, 'report'],
  [OnScreen, 'onScreen'],
]);

const nothing = () => undefined;

const EMPTY: Omit<PlayerSlots, 'rest'> = {
  media: null,
  actions: null,
  panel: null,
  elsewhere: null,
  title: null,
  subtitle: null,
  warning: null,
  transport: { tileAt: () => null },
  upNext: { data: { nextEpisodes: [], recommendations: [] } },
  credits: {},
  postPlay: { item: null },
  onScreen: {},
  subtitles: {
    appearance: DEFAULT_SUB_APPEARANCE,
    onAppearanceChange: nothing,
    gen: {
      canCreate: false,
      canDelete: false,
      caps: null,
      pending: [],
      onCancel: nothing,
      onDelete: nothing,
      onStart: nothing,
    },
  },
};

function filled(child: ReactElement): Partial<PlayerSlots> | undefined {
  const face = FACES.get(child.type);
  if (face) {
    return { [face]: child };
  }
  const setting = SETTINGS.get(child.type);
  return setting && { [setting]: child.props };
}

/** What each part written directly under `<Player.Root>` fills, and what stands in
 *  for the ones left out. `rest` is everything else, in the order it was written. */
export function sortSlots(children: ReactNode): PlayerSlots {
  const slots = { ...EMPTY };
  const rest: ReactNode[] = [];
  Children.forEach(children, (child) => {
    const part = isValidElement(child) ? filled(child) : undefined;
    if (part) {
      Object.assign(slots, part);
    } else if (child != null) {
      rest.push(child);
    }
  });
  return { ...slots, rest: Children.toArray(rest) };
}
