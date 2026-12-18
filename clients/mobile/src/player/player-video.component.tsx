import type { ComponentProps, Ref } from 'react';
import type { NativeSubtitle } from './native-subtitle';
import { PlayerChrome } from './player-chrome.component';
import { type PlayerVideoHandle, VideoSurface } from './video-surface.component';

type PlayerVideoProps = Omit<
  ComponentProps<typeof PlayerChrome>,
  'onPip' | 'compact' | 'external'
> & {
  nativeSubtitle: NativeSubtitle | null;
  fullscreen: boolean;
  ref?: Ref<PlayerVideoHandle>;
};

export function PlayerVideo({
  nativeSubtitle,
  fullscreen,
  ref,
  ...chrome
}: Readonly<PlayerVideoProps>) {
  return (
    <VideoSurface
      ref={ref}
      player={chrome.engine.player}
      fill={chrome.fill}
      nativeSubtitle={nativeSubtitle}
    >
      {({ inPip, external, startPip }) => (
        <PlayerChrome
          {...chrome}
          compact={!fullscreen}
          external={external}
          cue={inPip || external ? '' : chrome.cue}
          onPip={startPip}
        />
      )}
    </VideoSurface>
  );
}
