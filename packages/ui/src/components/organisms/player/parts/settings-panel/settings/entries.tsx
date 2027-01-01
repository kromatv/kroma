import type { MessageKey, Translate } from '@kromatv/i18n';
import type { ReactNode } from 'react';
import { ambientLabel } from '#ui/components/organisms/player/lib/ambient-light';
import { audioFilterLabels } from '#ui/components/organisms/player/lib/audio-filter';
import { currentChapter } from '#ui/components/organisms/player/lib/chapters';
import type { ControlId } from '#ui/components/organisms/player/lib/nav';
import { saysAnything } from '#ui/components/organisms/player/lib/on-screen';
import { subtitleName } from '#ui/components/organisms/player/lib/subtitle-name';
import {
  IconAmbient,
  IconAppearance,
  IconAudioFilter,
  IconAudioTrack,
  IconChapters,
  IconGear,
  IconOnScreen,
  IconQuality,
  IconReport,
  IconSpeed,
  IconStats,
  IconSubtitles,
} from '#ui/components/organisms/player/parts/icons.component';
import type { PanelSettings } from '../settings-panel-props';
import { audioTrackName } from './audio-track-name';
import { speedLabel } from './speed-label';

/** The sub-views the menu can open. `menu` is the list itself; the toggles
 *  (statistics) act in place and never become a view. */
export type View =
  | 'menu'
  | 'onScreen'
  | 'chapters'
  | 'quality'
  | 'engine'
  | 'audio'
  | 'audioFilter'
  | 'ambient'
  | 'subtitles'
  | 'appearance'
  | 'speed'
  | 'report';

export type SubViewId = Exclude<View, 'menu'>;

/** One main-menu row: a sub-view to open, a switch to flip, or a control the
 *  transport row could not fit. A row that has an `on` is a switch. */
export interface Entry {
  id: SubViewId | 'stats' | ControlId;
  icon: ReactNode;
  label: string;
  value?: string;
  on?: boolean;
  activate: () => void;
}

interface Setting {
  id: SubViewId | 'stats';
  icon: ReactNode;
  label: MessageKey;
  offered?: (settings: PanelSettings) => boolean;
  value?: (settings: PanelSettings, t: Translate) => string | null | undefined;
}

const SETTINGS: readonly Setting[] = [
  {
    id: 'onScreen',
    icon: <IconOnScreen />,
    label: 'player.onScreen',
    offered: ({ onScreen }) => saysAnything(onScreen),
  },
  {
    id: 'chapters',
    icon: <IconChapters />,
    label: 'player.chapters',
    offered: ({ chapters = [] }) => chapters.length > 1,
    value: ({ chapters = [], controller }) =>
      currentChapter(chapters, controller.cur * 1000)?.title,
  },
  {
    id: 'quality',
    icon: <IconQuality />,
    label: 'player.quality',
    value: ({ controller: c }) => c.qualities.find((q) => q.id === c.qualityId)?.label,
  },
  {
    id: 'engine',
    icon: <IconGear />,
    label: 'playbackEngine.title',
    offered: ({ controller }) => Boolean(controller.engines?.length),
    value: ({ controller: c }) => c.engines?.find((e) => e.id === c.engineId)?.label,
  },
  {
    id: 'audio',
    icon: <IconAudioTrack />,
    label: 'player.audioTrack',
    value: ({ controller: c }, t) => {
      const track = c.audioTracks.find((a) => a.index === c.audioIndex);
      return track && audioTrackName(t, track);
    },
  },
  {
    id: 'audioFilter',
    icon: <IconAudioFilter />,
    label: 'player.audioFilters',
    offered: ({ controller }) => controller.audioFilterSupported,
    value: ({ controller }, t) => audioFilterLabels(t)[controller.audioFilter],
  },
  {
    id: 'subtitles',
    icon: <IconSubtitles />,
    label: 'player.subtitles',
    value: ({ controller: c }, t) =>
      subtitleName(
        t,
        c.subtitles.find((s) => s.index === c.subtitleIndex),
      ),
  },
  { id: 'appearance', icon: <IconAppearance />, label: 'player.subAppearance' },
  {
    id: 'ambient',
    icon: <IconAmbient />,
    label: 'player.ambient',
    offered: ({ ambient }) => ambient !== undefined,
    value: ({ ambient }, t) => ambient && ambientLabel(t, ambient.mode),
  },
  {
    id: 'speed',
    icon: <IconSpeed />,
    label: 'player.speed',
    offered: ({ controller }) => controller.rateSupported !== false,
    value: ({ controller }, t) => speedLabel(t, controller.rate),
  },
  { id: 'stats', icon: <IconStats />, label: 'player.stats' },
  {
    id: 'report',
    icon: <IconReport />,
    label: 'report.action',
    offered: ({ onReport }) => onReport !== undefined,
  },
];

/** Every setting the panel offers, in the order it is read. A row appears only
 *  when the thing behind it exists. */
export function menuEntries(
  settings: PanelSettings,
  t: Translate,
  go: (view: SubViewId) => void,
): Entry[] {
  return SETTINGS.filter(({ offered }) => offered?.(settings) ?? true).map(
    ({ id, icon, label, value }) => {
      if (id === 'stats') {
        const { statsOn, onToggleStats } = settings;
        return { id, icon, label: t(label), on: statsOn, activate: onToggleStats };
      }
      const now = value?.(settings, t) ?? undefined;
      return { id, icon, label: t(label), value: now, activate: () => go(id) };
    },
  );
}

/** The panel's title: the menu's own, or the row that opened the sub-view. */
export function panelTitle(view: View, entries: readonly Entry[], t: Translate): string {
  if (view === 'menu') {
    return t('player.settings');
  }
  return entries.find((e) => e.id === view)?.label ?? '';
}
