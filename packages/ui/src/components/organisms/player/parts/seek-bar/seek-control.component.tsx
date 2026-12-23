import { currentChapterIndex } from '#ui/components/organisms/player/lib/chapters';
import { offsetAt } from '#ui/components/organisms/player/lib/seek-track';
import type { Chapter } from '#ui/components/organisms/player/types';
import { useFocusWithin } from '#ui/lib/focus/focus-within.hook';
import type { SeekBarProps } from './seek-bar.component';
import { useSeekPointer } from './seek-pointer.hook';
import { SeekPreview } from './seek-preview.component';
import { SeekStop } from './seek-stop.component';
import { SeekTrack } from './seek-track.component';

type LabelProps = 'total' | 'endsAt' | 'chapterLabel' | 'onChapters' | 'labels';

interface SeekControlProps extends Omit<SeekBarProps, LabelProps> {
  scale: number;
}

const segmentsOf = ({ chapters, dur }: Pick<SeekBarProps, 'chapters' | 'dur'>): Chapter[] =>
  chapters.length > 0 ? chapters : [{ startMs: 0, endMs: dur * 1000, title: '', kind: 'chapter' }];

/** The bar itself: one stop for the remote, a track for a finger, and the
 * preview above whichever moment either of them points at. */
export function SeekControl(props: Readonly<SeekControlProps>) {
  const { scale } = props;
  const within = useFocusWithin(props.onFocus, props.onBlur);
  const segs = segmentsOf(props);
  const shown = props.seekPreview ?? props.cur;
  const focusedAt = within.focused ? shown : null;
  const { sec, track, handlers } = useSeekPointer({ ...props, segs, focusedAt });
  const active = sec == null ? -1 : currentChapterIndex(segs, sec * 1000);
  return (
    <SeekStop {...props} shown={shown} within={within}>
      <SeekPreview
        sec={sec}
        name={segs[active]?.title}
        centre={offsetAt((sec ?? 0) * 1000, segs, track.width)}
        trackWidth={track.width}
        tileAt={props.tileAt}
        scale={scale}
      />
      <SeekTrack
        track={track}
        handlers={handlers}
        segs={segs}
        active={active}
        shown={shown}
        bufEnd={props.bufEnd}
        scale={scale}
      />
    </SeekStop>
  );
}
