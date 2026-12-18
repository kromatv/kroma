import type { PlayerNavActions } from '#ui/components/organisms/player/hooks/use-player-nav.hook';
import type { ControlId, Overlay } from '#ui/components/organisms/player/lib/nav';

type Open = (overlay: Exclude<Overlay, null>) => void;

/** What each control of the transport row does when it is pressed. */
export const CONTROL_ACTIONS: Readonly<
  Record<ControlId, (actions: PlayerNavActions, open: Open) => void>
> = {
  rewind: (a) => a.seekNudge(-1, 'tap'),
  play: (a) => a.togglePlay(),
  forward: (a) => a.seekNudge(1, 'tap'),
  next: (a) => a.onNext(),
  volume: (a) => a.toggleMute(),
  subtitles: (_, open) => open('subtitles'),
  audio: (_, open) => open('audio'),
  settings: (_, open) => open('settings'),
  cast: (a) => a.onCast?.(),
  airplay: (a) => a.onAirPlay?.(),
  pip: (a) => a.togglePip(),
  fullscreen: (a) => a.toggleFullscreen(),
};
