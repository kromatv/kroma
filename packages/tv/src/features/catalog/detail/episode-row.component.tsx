import type { MediaItem } from '@kromatv/client/media';
import {
  Box,
  Frost,
  promote,
  radius as cornerRadius,
  Row,
  styles,
  useStyles,
} from '@kromatv/ui/kit';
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
  onFocus?: () => void;
}

/** One episode, as a row. Its three buttons are the only places the focus
 * stops: the card lights up while one of them holds it. */
export function EpisodeRow({
  episode,
  still,
  watched,
  progress,
  onFocus,
  ...on
}: Readonly<EpisodeRowProps>) {
  const s = useStyles(sDefinition);
  const { holder, watch } = useFocusHolder<EpisodeAction>(onFocus);
  const seen = { watched, progress };
  const lit = holder !== null;

  return (
    <Frost>
      <Box style={[s.row, watched ? s.rowWatched : null, lit ? s.rowLit : null]}>
        <Row gap={26}>
          <EpisodeStill episode={episode} still={still} seen={seen} playLit={holder === 'play'} />
          <Box flex={1} gap={8}>
            <EpisodeText episode={episode} seen={seen} lit={lit} />
            <EpisodeActions seen={seen} watch={watch} {...on} />
          </Box>
        </Row>
      </Box>
    </Frost>
  );
}

const sDefinition = styles({
  row: { p: 18, radius: cornerRadius.row, bg: 'tint/2.5', border: 'tint/5', ...promote() },
  rowLit: { bg: 'tint/6', borderColor: 'tint/12' },
  rowWatched: { borderColor: 'accentWash/22' },
});
