import { diagnosePlaybackFailure, nativePlaybackFailure } from '../playback-failure';
import { stopNativePlayer } from './shutdown';
import { type EngineRig, isCurrent, patchCore } from './types';

interface LoadFailure {
  error: unknown;
  uri: string;
  id: number;
}

function diagnose({ core, show }: EngineRig, { error, uri, id }: LoadFailure): void {
  void diagnosePlaybackFailure(uri, error)
    .then((failure) => {
      if (core.active && core.loadId === id) {
        show({ failure });
      }
    })
    .catch(() => undefined);
}

/** Gives up on load `id`: stops the player, shows its own reason, and the
 * server's once it answers. A failure of an older load is ignored. */
export function failTerminal(rig: EngineRig, failure: LoadFailure): void {
  const { core, player, localUri, show } = rig;
  if (!isCurrent(core, failure.id)) {
    return;
  }
  patchCore(core, { terminal: true, resumeOnLoad: false, pendingSeek: null, started: false });
  stopNativePlayer(player);
  show({
    failed: true,
    failure: nativePlaybackFailure(failure.error),
    ready: false,
    waiting: false,
    playing: false,
  });
  if (!localUri) {
    diagnose(rig, failure);
  }
}
