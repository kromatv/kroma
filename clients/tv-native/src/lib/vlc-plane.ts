// Media3 has no second chance for a file the chip refuses (HEVC Main10 on 8 bits, VC-1, MPEG-2);
// VLC brings its own decoders. Apple builds no module, so `VlcPlayerView` is null there.

import { vlcBackendFor } from '@kromatv/tv/vlc-plane';
import { releaseVlcPlayers, VlcPlayerView } from '../../modules/vlc-player';

export const { getVlcPlane, vlcAvailable, releaseVlcPlanes } = vlcBackendFor(
  VlcPlayerView,
  releaseVlcPlayers,
);
export type { VlcPlaneProps, VlcPlaneStats } from '@kromatv/tv/vlc-plane';
export { VLC_CACHE_MS } from '@kromatv/tv/vlc-plane';
