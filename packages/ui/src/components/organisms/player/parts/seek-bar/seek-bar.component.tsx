import { Box } from '#ui/components/atoms/box';
import { scaler } from '#ui/components/organisms/player/lib/metrics';
import type { Chapter } from '#ui/components/organisms/player/types';
import type { StoryboardTile } from '#ui/services/storyboard.hook';
import { SeekBarLabels } from './seek-bar-labels.component';
import { SeekControl } from './seek-control.component';

export interface SeekBarProps {
  cur: number;
  dur: number;
  /** How far ahead the backend holds, in absolute seconds. `null` when it has
   *  none to report, and then the track carries no buffered fill at all. */
  bufEnd: number | null;
  seekPreview: number | null;
  /** Empty = one continuous segment over the whole runtime. */
  chapters: Chapter[];
  tileAt: (sec: number) => StoryboardTile | null;
  elapsed: string;
  chapterLabel?: string;
  /** Pressing the chapter's name above the bar opens the chapter list. */
  onChapters?: () => void;
  total: string;
  endsAt: string;
  scale?: number;
  /** `none` draws the track alone, for a host that prints the times beside it. Default `above`. */
  labels?: 'above' | 'none';
  onScrub: (sec: number) => void;
  onScrubCommit: () => void;
  /** Where a cursor over the bar points, `null` once it leaves. */
  onAim?: (sec: number | null) => void;
  /** OK on the focused bar. */
  onActivate: () => void;
  /** Left or Right on the focused bar: a step back or forward through the film. */
  onNudge: (dir: -1 | 1) => void;
  onFocus: () => void;
  onBlur: () => void;
}

export function SeekBar({
  total,
  endsAt,
  chapterLabel,
  onChapters,
  scale = 1,
  labels = 'above',
  ...control
}: Readonly<SeekBarProps>) {
  if (labels === 'none') {
    return (
      <Box mb={0} dir="ltr">
        <SeekControl {...control} scale={scale} />
      </Box>
    );
  }
  return (
    <Box mb={scaler(scale)(20)} dir="ltr">
      <SeekBarLabels
        elapsed={control.elapsed}
        total={total}
        endsAt={endsAt}
        chapterLabel={chapterLabel}
        onChapters={onChapters}
        scale={scale}
      />
      <SeekControl {...control} scale={scale} />
    </Box>
  );
}
