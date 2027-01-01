// Drawn by the Root: a transport row a caller could rearrange would break D-pad traversal
// (DESIGN.md §3, T5).

import type { StoryboardTile } from '#ui/services/storyboard.hook';
import type { OnScreenData, PersonSeen } from './lib/on-screen';
import type { SubtitleAppearance } from './lib/subtitle-appearance';
import type { PlayerMarker, PlayerReportCategory } from './media-types';
import type { CreditsCardItem } from './parts/credits-card';
import type { PostPlayItem } from './parts/post-play';
import type { SubtitleGenBundle } from './parts/settings-panel/settings/gen';
import type { UpNextData, UpNextItem } from './parts/up-next-sheet';
import { useSlot } from './player-scope.component';
import type { Chapter } from './types';

interface PlayerTransportProps {
  /** The file's own chapters. Without two, the bar is cut where the `Credits`
   *  part's markers start and end, and no chapter list is offered. */
  chapters?: readonly Chapter[];
  /** The storyboard tile under the scrub head, by second. */
  tileAt: (sec: number) => StoryboardTile | null;
}

/** The scrub bar and the control row. Written to give it a storyboard and
 *  chapters; the row itself is the Root's, which sheds controls a narrow stage
 *  has no room for and keeps the D-pad order honest. */
function Transport(_props: Readonly<PlayerTransportProps>) {
  useSlot('Transport');
  return null;
}

interface PlayerUpNextProps {
  data: UpNextData;
  onPlay?: (item: UpNextItem) => void;
}

/** The peeking sheet of what to watch next. */
function UpNext(_props: Readonly<PlayerUpNextProps>) {
  useSlot('UpNext');
  return null;
}

interface PlayerCreditsProps {
  /** Where the film's intro and credits are, so the card knows when to rise. */
  markers?: readonly PlayerMarker[];
  /** The episode the card offers. */
  next?: CreditsCardItem | null;
  /** Given one, the chrome also grows a "next" control. */
  onPlay?: () => void;
  /** Told when the person turns the countdown down, with its button or Back. */
  onCancel?: () => void;
  /** Any value that CHANGES while the countdown runs calls it off, as turning
   *  it down does, without telling `onCancel`. */
  cancelOn?: unknown;
}

/** The card that offers the next episode over the closing credits. */
function Credits(_props: Readonly<PlayerCreditsProps>) {
  useSlot('Credits');
  return null;
}

interface PlayerPostPlayProps {
  /** The film offered when this one ends with no next episode queued. With none
   *  the player leaves instead of parking on a dead frame. */
  item: PostPlayItem | null;
  /** Where the second action goes. Falls back to `<Player.Root onClose>`. */
  onHome?: () => void;
}

/** The full-screen offer at the end of the film. */
function PostPlay(_props: Readonly<PlayerPostPlayProps>) {
  useSlot('PostPlay');
  return null;
}

interface PlayerSkipIntroProps {
  /** Whether the film is inside its detected intro window. The pill is only
   *  offered while this is true. */
  active?: boolean;
  onSkip: () => void;
}

/** The skip pill, over the bottom right of the stage. */
function SkipIntro(_props: Readonly<PlayerSkipIntroProps>) {
  useSlot('SkipIntro');
  return null;
}

interface PlayerResumeProps {
  /** The second playback opened on. Write the slot only where a film really did
   *  resume. */
  at: number;
  /** The picture on the card, the art the host would show for this title. */
  art?: string | null;
}

/** The prompt that says a film opened where it was left, and offers the way back
 *  to the beginning. It leaves on its own. */
function Resume(_props: Readonly<PlayerResumeProps>) {
  useSlot('Resume');
  return null;
}

interface PlayerSubtitlesProps {
  appearance: SubtitleAppearance;
  onAppearanceChange: (next: Partial<SubtitleAppearance>) => void;
  /** Everything the panel needs to drive generation. */
  gen: SubtitleGenBundle;
}

/** The subtitles half of the settings panel: the picked track, how it looks, and
 *  generating a new one. */
function Subtitles(_props: Readonly<PlayerSubtitlesProps>) {
  useSlot('Subtitles');
  return null;
}

interface PlayerOnScreenProps {
  /** Who is on screen and what is heard, all along the film. With nothing in it, or
   *  until it is there, the player says nothing of it. */
  data?: OnScreenData;
  /** Opens the page of somebody of the cast. Without it nobody has one. */
  onPerson?: (person: PersonSeen) => void;
}

/** The line under the title that says who is on screen and which song plays, and the
 *  list it opens. */
function OnScreen(_props: Readonly<PlayerOnScreenProps>) {
  useSlot('OnScreen');
  return null;
}

interface PlayerReportProps {
  onReport: (category: PlayerReportCategory) => Promise<void>;
}

/** Reporting a problem with what is playing. The settings menu grows the row
 *  only when this is written, so a surface with its own flow is unaffected. */
function Report(_props: Readonly<PlayerReportProps>) {
  useSlot('Report');
  return null;
}

export type {
  PlayerCreditsProps,
  PlayerOnScreenProps,
  PlayerPostPlayProps,
  PlayerReportProps,
  PlayerResumeProps,
  PlayerSkipIntroProps,
  PlayerSubtitlesProps,
  PlayerTransportProps,
  PlayerUpNextProps,
};
export { Credits, OnScreen, PostPlay, Report, Resume, SkipIntro, Subtitles, Transport, UpNext };
