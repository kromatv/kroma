import type { Ref } from 'react';
import type { AmbientLight } from '#ui/components/organisms/player/lib/ambient-light';
import type { ControlId, PanelHandle } from '#ui/components/organisms/player/lib/nav';
import type { OnScreenData, PersonSeen } from '#ui/components/organisms/player/lib/on-screen';
import type { SubtitleAppearance } from '#ui/components/organisms/player/lib/subtitle-appearance';
import type { PlayerReportCategory } from '#ui/components/organisms/player/media-types';
import type { Chapter, PlayerController } from '#ui/components/organisms/player/types';
import type { StoryboardTile } from '#ui/services/storyboard.hook';
import type { View } from './settings/entries';
import type { SubtitleGenBundle } from './settings/gen';

/** What the panel shows and changes, whichever view it is on. */
export interface PanelSettings {
  controller: PlayerController;
  /** The film's own chapters. Two or more grow a Chapters row that lists them. */
  chapters?: readonly Chapter[];
  /** The storyboard frame at a second, for each chapter's picture. */
  tileAt?: (sec: number) => StoryboardTile | null;
  /** Who is on screen and what is heard. With anything in it, a row lists it. */
  onScreen?: OnScreenData;
  /** Opens the page of somebody listed there. */
  onPerson?: (person: PersonSeen) => void;
  /** Controls the transport row had no room for (see ../lib/metrics). The panel
   *  grows a row for each, so a narrow window moves them here instead of losing
   *  them. Empty on any stage wide enough for the whole row. */
  overflow?: readonly ControlId[];
  /** Run one of those controls. The player closes the panel first: pip, cast
   *  and the next episode all change what is on screen behind it. */
  onControl?: (id: ControlId) => void;
  appearance: SubtitleAppearance;
  onAppearanceChange: (p: Partial<SubtitleAppearance>) => void;
  statsOn: boolean;
  onToggleStats: () => void;
  subtitleGen: SubtitleGenBundle;
  /** Report a problem with what is playing. The menu grows the row only when the
   *  host provides this, so a surface with its own reporting flow (or none) is
   *  unaffected. */
  onReport?: (category: PlayerReportCategory) => Promise<void>;
  /** The glow around the picture. The menu grows its row only when the stage can draw one. */
  ambient?: AmbientLight;
  onClose: () => void;
}

export interface SettingsPanelProps extends PanelSettings {
  /** The panel's width in px, from `panelGeometry` - the whole stage once a 44%
   *  panel would be too narrow to read. */
  width?: number;
  /** The panel covers the stage, so there is no scrim left to tap. */
  covers?: boolean;
  /** The chrome's scale (see ../lib/metrics). */
  scale?: number;
  /** Open straight into a sub-view (the Audio / Subtitles cluster quick-access). */
  initialView?: View;
  /** False while the panel is leaving: it stays mounted for the exit, and the
   *  picture expands from under it rather than from under nothing. */
  shown?: boolean;
  ref?: Ref<PanelHandle>;
}
