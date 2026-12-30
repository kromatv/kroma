import type { MediaItem } from '@kromatv/client/media';
import { episodePlace, episodeTag, titleRuntime } from '@kromatv/core';
import { useEndsAt, useT } from '@kromatv/ui';
import { Box, ClampedText, FocusRegion, styles, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { EpisodeActions } from '#tv/features/catalog/detail/episode-actions.component';
import {
  type EpisodeSeen,
  percentUnderWay,
  remainingMs,
} from '#tv/features/catalog/detail/episode-facts';
import type { FocusWatch } from '#tv/features/catalog/detail/use-focus-holder.hook';
import { useNav } from '#tv/shared/navigation/router';
import { WatchedProgress } from '#tv/shared/ui/watched-progress.component';
import { episodeName } from './episode-line.component';

const WHOLE = 100;
const STORY_LINES = 3;

const s = styles({
  words: { gap: 20, maxW: 900 },
  names: { gap: 8 },
  bar: { w: 420 },
});

const nothing = () => undefined;
const UNWATCHED: FocusWatch = { onFocus: nothing, onBlur: nothing };
const unwatched = () => UNWATCHED;

interface EpisodePanelProps {
  episode: MediaItem;
  showTitle: string;
  seen: EpisodeSeen;
  onPlay: () => void;
  onToggleWatched: () => void;
}

function Names({ episode, seen }: Readonly<Pick<EpisodePanelProps, 'episode' | 'seen'>>) {
  const t = useT();
  const time = useEndsAt(remainingMs(episode, seen));
  const facts = [titleRuntime(t, episode), time ? t('content.endsAtShort', { time }) : null];

  return (
    <Box style={s.names}>
      <Text variant="labelTv" color="text/82" lines={1} onArt>
        {episodePlace(t, episode)}
      </Text>
      <Text variant="titleTv" lines={2} onArt>
        {episodeName(episode)}
      </Text>
      <Text variant="labelTv" color="text/82" lines={1} onArt>
        {facts.filter(Boolean).join(' · ')}
      </Text>
    </Box>
  );
}

function Actions({ canRead, ...props }: Readonly<EpisodePanelProps & { canRead: boolean }>) {
  const { episode, showTitle, seen, onPlay, onToggleWatched } = props;
  const { go } = useNav();
  const title = [showTitle, episodeTag(episode)].filter(Boolean).join(' · ');
  const text = episode.metadata?.overview;
  const read = () => text && go('reading', { kicker: title, title: episodeName(episode), text });

  return (
    <FocusRegion>
      <EpisodeActions
        seen={seen}
        watch={unwatched}
        onPlay={onPlay}
        onToggleWatched={onToggleWatched}
        onReport={() => go('report', { kind: 'episode', id: episode.id, title })}
        onRead={canRead ? read : undefined}
      />
    </FocusRegion>
  );
}

/** The episode the remote is on: where it stands in the series, its name, its recap, how far the
 *  viewer is in it, and what can be done with it. */
export function EpisodePanel(props: Readonly<EpisodePanelProps>) {
  const { episode, seen } = props;
  const [cut, setCut] = useState(false);
  const recap = episode.metadata?.overview;
  const percent = percentUnderWay(seen);

  return (
    <Box style={s.words}>
      <Names episode={episode} seen={seen} />
      {recap ? (
        <ClampedText variant="bodyTv" color="text/82" lines={STORY_LINES} onCut={setCut}>
          {recap}
        </ClampedText>
      ) : null}
      {percent === null ? null : (
        <Box style={s.bar}>
          <WatchedProgress share={percent / WHOLE} thickness={8} />
        </Box>
      )}
      <Actions {...props} canRead={Boolean(recap) && cut} />
    </Box>
  );
}
