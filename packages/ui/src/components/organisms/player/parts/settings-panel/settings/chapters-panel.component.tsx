import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { formatTimecode } from '#ui/lib/language/intl';
import type { StoryboardTile } from '#ui/services/storyboard.hook';
import { tileAcross } from '#ui/services/storyboard-tile';
import { currentChapterIndex } from '../../../lib/chapters';
import type { Chapter } from '../../../types';
import { StoryboardThumb } from '../../storyboard-thumb';
import { panel } from './panel-style';
import { SelectRow } from './select-row.component';

const THUMB_W = 96;
const THUMB_LEAD_SEC = 10;

interface ChaptersPanelProps {
  chapters: readonly Chapter[];
  cur: number;
  tileAt: (sec: number) => StoryboardTile | null;
  onSelect: (chapter: Chapter) => void;
}

function thumbSec(chapter: Chapter): number {
  const lead = Math.min(THUMB_LEAD_SEC, (chapter.endMs - chapter.startMs) / 4000);
  return chapter.startMs / 1000 + Math.max(0, lead);
}

/** Every chapter of the film, with the frame it opens on and the time it starts
 *  at. The list opens on the one playing, and picking one goes there. */
export function ChaptersPanel({ chapters, cur, tileAt, onSelect }: Readonly<ChaptersPanelProps>) {
  const playing = currentChapterIndex(chapters, cur * 1000);

  return (
    <FocusColumn style={panel.panelList}>
      {chapters.map((chapter, at) => {
        const tile = tileAcross(tileAt(thumbSec(chapter)), THUMB_W);
        return (
          <SelectRow
            key={chapter.startMs}
            label={chapter.title ?? ''}
            sub={formatTimecode(chapter.startMs / 1000)}
            selected={at === playing}
            leading={tile ? <StoryboardThumb tile={tile} /> : null}
            onActivate={() => onSelect(chapter)}
          />
        );
      })}
    </FocusColumn>
  );
}
