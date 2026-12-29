import type { ComponentProps, Ref } from 'react';
import type { Engine } from './engine';
import type { NativeSubtitle } from './native-subtitle';
import { PlayerChrome } from './player-chrome.component';
import { RoomBeside, RoomSight } from './room/room-chrome.component';
import { type PlayerVideoHandle, VideoSurface } from './video-surface.component';

type PlayerVideoProps = Omit<
  ComponentProps<typeof PlayerChrome>,
  'engine' | 'onPip' | 'compact' | 'external'
> & {
  engine: Engine;
  nativeSubtitle: NativeSubtitle | null;
  fullscreen: boolean;
  ref?: Ref<PlayerVideoHandle>;
};

const NO_SUBTITLE = { cue: '', pictures: null };

export function PlayerVideo({
  nativeSubtitle,
  fullscreen,
  ref,
  ...chrome
}: Readonly<PlayerVideoProps>) {
  return (
    <RoomBeside fullscreen={fullscreen} title={chrome.item.title}>
      <VideoSurface
        ref={ref}
        player={chrome.engine.player}
        fill={chrome.fill}
        nativeSubtitle={nativeSubtitle}
      >
        {({ external, elsewhere, startPip }) => (
          <>
            <RoomSight elsewhere={elsewhere} />
            <PlayerChrome
              {...chrome}
              compact={!fullscreen}
              external={external}
              {...(elsewhere && NO_SUBTITLE)}
              onPip={startPip}
            />
          </>
        )}
      </VideoSurface>
    </RoomBeside>
  );
}
