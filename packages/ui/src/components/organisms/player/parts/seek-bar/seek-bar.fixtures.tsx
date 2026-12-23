import { useCallback, useRef, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Ground } from '#ui/components/atoms/ground';
import { currentChapter } from '#ui/components/organisms/player/lib/chapters';
import { CHAPTERS, fakeTileAt } from '#ui/components/organisms/player/player.fixture';
import { stillArt } from '#ui/lib/image/sample-art';
import { formatTimecode } from '#ui/lib/language/intl';
import { SeekBar } from './seek-bar.component';

export interface ScrubbableProps {
  cur: number;
  dur: number;
  bufEnd: number;
  endsAt: string;
  withChapters: boolean;
  scrubbing: boolean;
  withPreview: boolean;
}

const NO_STORYBOARD = () => null;
const STORYBOARD = fakeTileAt([stillArt(0), stillArt(1), stillArt(2), stillArt(3)]);
const idle = () => {};
const IDLE = { onActivate: idle, onFocus: idle, onBlur: idle };

export function Scrubbable({
  withChapters,
  scrubbing,
  withPreview,
  cur: from,
  ...times
}: Readonly<ScrubbableProps>) {
  const { cur, preview, ...handlers } = useScrubbing(from, times.dur);
  const chapters = withChapters ? CHAPTERS : [];
  const seekPreview = preview ?? (scrubbing ? Math.min(times.dur, cur + 900) : null);
  const shown = seekPreview ?? cur;
  return (
    <Ground tone="dark" flex>
      <Box flex justify="flex-end" bg="bg" px={34} pb={60}>
        <SeekBar
          {...times}
          {...handlers}
          {...IDLE}
          cur={cur}
          chapters={chapters}
          seekPreview={seekPreview}
          elapsed={formatTimecode(shown)}
          chapterLabel={currentChapter(chapters, shown * 1000)?.title ?? ''}
          total={formatTimecode(times.dur)}
          tileAt={withPreview ? STORYBOARD : NO_STORYBOARD}
        />
      </Box>
    </Ground>
  );
}

function useScrubbing(from: number, dur: number) {
  const [cur, setCur] = useState(from);
  const [seen, setSeen] = useState(from);
  const [preview, setPreview] = useState<number | null>(null);
  if (seen !== from) {
    setSeen(from);
    setCur(from);
  }

  // The pending position is a ref as well as state so the handlers stay
  // identity-stable and the PanResponder is not rebuilt mid-drag.
  const pending = useRef<number | null>(null);
  const onScrub = useCallback((sec: number) => {
    pending.current = sec;
    setPreview(sec);
  }, []);
  const onScrubCommit = useCallback(() => {
    if (pending.current != null) {
      setCur(pending.current);
    }
    pending.current = null;
    setPreview(null);
  }, []);
  const onNudge = (dir: -1 | 1) => setCur((at) => Math.min(dur, Math.max(0, at + dir * 10)));

  return { cur, preview, onScrub, onScrubCommit, onNudge };
}
