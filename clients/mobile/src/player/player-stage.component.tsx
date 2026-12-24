import { useRef } from 'react';
import { useClient } from '#mobile/lib/session';
import { PlayerLayout } from './player-layout.component';
import { OfferRoom } from './room/room-offer.component';
import {
  type Stage,
  StageDetails,
  StageHeader,
  StagePanels,
  StageTransport,
  StageVideo,
} from './stage-parts.component';
import { useExternalPlayback } from './use-external-playback.hook';
import type { Playback, PlayedSource } from './use-playback.hook';
import { usePlayerChapters } from './use-player-chapters.hook';
import type { PlayerExits } from './use-player-exits.hook';
import { usePlayerPanels } from './use-player-panels.hook';
import type { PlayerPresentation } from './use-player-presentation.hook';
import type { RelatedTitles } from './use-related-titles.hook';
import { useStoryboard } from './use-storyboard.hook';
import type { PlayerVideoHandle } from './video-surface.component';

type PlayerStageProps = Readonly<{
  source: PlayedSource;
  playback: Playback;
  presentation: PlayerPresentation;
  related: RelatedTitles;
  exits: PlayerExits;
}>;

function useStage(props: PlayerStageProps): Stage {
  const { item, localUri, offline } = props.source;
  const { engine } = props.playback;
  const client = useClient();
  return {
    ...props,
    panels: usePlayerPanels(),
    casting: useExternalPlayback(engine.player),
    tileFor: useStoryboard({ client, item, enabled: !localUri, offline }),
    chapters: usePlayerChapters(item, { durSec: engine.dur, online: !localUri }),
  };
}

/** A title that plays: its video, what surrounds it upright, and the panels the
 * viewer opens over it. */
export function PlayerStage(props: PlayerStageProps) {
  const stage = useStage(props);
  const video = useRef<PlayerVideoHandle>(null);
  const { fullscreen, fold } = stage.presentation;
  return (
    <OfferRoom item={stage.source.item} engine={stage.playback.engine}>
      <PlayerLayout
        fullscreen={fullscreen}
        fold={fold}
        header={<StageHeader stage={stage} />}
        transport={<StageTransport stage={stage} onPip={() => video.current?.startPip()} />}
        details={<StageDetails stage={stage} />}
        video={<StageVideo stage={stage} ref={video} />}
      >
        <StagePanels stage={stage} />
      </PlayerLayout>
    </OfferRoom>
  );
}
