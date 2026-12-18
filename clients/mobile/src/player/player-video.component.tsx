import type { ComponentProps, Ref } from 'react';
import type { NativeSubtitle } from './native-subtitle';
import { PlayerChrome } from './player-chrome.component';
import { type PlayerVideoHandle, VideoSurface } from './video-surface.component';

export function PlayerVideo({
  nativeSubtitle,
  fullscreen,
  ref,
  ...chrome
}: Readonly<
  Omit<ComponentProps<typeof PlayerChrome>, 'onPip' | 'compact'> & {
    nativeSubtitle: NativeSubtitle | null;
    fullscreen: boolean;
    ref?: Ref<PlayerVideoHandle>;
  }
>) {
  return (
    <VideoSurface
      ref={ref}
      player={chrome.engine.player}
      fill={chrome.fill}
      nativeSubtitle={nativeSubtitle}
    >
      {({ inPip, startPip }) => (
        <PlayerChrome
          {...chrome}
          compact={!fullscreen}
          cue={inPip ? '' : chrome.cue}
          onPip={startPip}
        />
      )}
    </VideoSurface>
  );
}
