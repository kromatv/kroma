import type { MediaItem } from '@kromatv/client/media';
import { Box, Frost, promote, radius as cornerRadius, Row, styles } from '@kromatv/ui/kit';
import { useState } from 'react';
import {
  type EpisodeAction,
  EpisodeActions,
} from '#tv/features/catalog/detail/episode-actions.component';
import type { EpisodeSeen } from '#tv/features/catalog/detail/episode-facts';
import { EpisodeStill } from '#tv/features/catalog/detail/episode-still.component';
import { EpisodeText } from '#tv/features/catalog/detail/episode-text.component';
import { useFocusHolder } from '#tv/features/catalog/detail/use-focus-holder.hook';

interface EpisodeRowProps extends EpisodeSeen {
  episode: MediaItem;
  still: string | null;
  onPlay: () => void;
  onToggleWatched: () => void;
  onReport: () => void;
  onRead: () => void;
  onFocus?: () => void;
}

/** One episode, as a row. Its buttons are the only places the focus stops: the
 * card lights up while one of them holds it. The one that opens the whole recap
 * is there while the row cuts it. */
export function EpisodeRow({
  episode,
  still,
  watched,
  progress,
  onFocus,
  onRead,
  ...on
}: Readonly<EpisodeRowProps>) {
  const { holder, watch } = useFocusHolder<EpisodeAction>(onFocus);
  const [cut, setCut] = useState(false);
  const seen = { watched, progress };
  const lit = holder !== null;

  return (
    <Frost>
      <Box style={[s.row, watched ? s.rowWatched : null, lit ? s.rowLit : null]}>
        <Row gap={26}>
          <EpisodeStill episode={episode} still={still} seen={seen} playLit={holder === 'play'} />
          <Box flex={1} gap={8}>
            <EpisodeText episode={episode} seen={seen} lit={lit} onRecapCut={setCut} />
            <EpisodeActions seen={seen} watch={watch} onRead={cut ? onRead : undefined} {...on} />
          </Box>
        </Row>
      </Box>
    </Frost>
  );
}

const s = styles({
  row: { p: 18, radius: cornerRadius.row, bg: 'tint/2.5', border: 'tint/5', ...promote() },
  rowLit: { bg: 'tint/6', borderColor: 'tint/12' },
  rowWatched: { borderColor: 'accentWash/22' },
});
