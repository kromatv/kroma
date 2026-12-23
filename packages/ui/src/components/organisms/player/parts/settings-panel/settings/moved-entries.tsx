import type { MessageKey, Translate } from '@kromatv/i18n';
import type { ReactNode } from 'react';
import type { ControlId } from '#ui/components/organisms/player/lib/nav';
import {
  IconCast,
  IconMute,
  IconNext,
  IconPip,
  IconSkipBack,
  IconSkipForward,
} from '#ui/components/organisms/player/parts/icons.component';
import type { PanelSettings } from '../settings-panel-props';
import type { Entry } from './entries';

// `audio`/`subtitles` are deliberately absent: the menu already lists both.
// Everything else the transport row can shed is here - `chromeMetrics` may drop
// a button precisely because this exists to catch it.
const MOVEABLE: Partial<Record<ControlId, { icon: ReactNode; label: MessageKey }>> = {
  next: { icon: <IconNext />, label: 'player.nextEpisode' },
  cast: { icon: <IconCast />, label: 'cast.moveToTv' },
  pip: { icon: <IconPip />, label: 'player.pip' },
  volume: { icon: <IconMute />, label: 'player.mute' },
  rewind: { icon: <IconSkipBack />, label: 'player.back10' },
  forward: { icon: <IconSkipForward />, label: 'player.fwd10' },
};

/** The controls the transport row had no room for. Volume is a toggle because
 *  that is what activating it does (mute), not a sub-view. */
export function movedEntries(settings: PanelSettings, t: Translate): Entry[] {
  const { controller, overflow = [], onControl } = settings;
  if (!onControl) {
    return [];
  }
  return overflow.flatMap((id) => {
    const row = MOVEABLE[id];
    if (!row) {
      return [];
    }
    return {
      id,
      icon: row.icon,
      label: t(row.label),
      on: id === 'volume' ? controller.muted : undefined,
      activate: () => onControl(id),
    };
  });
}
