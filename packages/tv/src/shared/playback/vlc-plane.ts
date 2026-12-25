// Browser shells have no VLC view; Metro takes the native adapter.
import { vlcBackendFor } from './vlc-backend';

export type { VlcPlaneProps, VlcPlaneStats } from './vlc-backend';
export { VLC_CACHE_MS } from './vlc-backend';
export const { getVlcPlane, vlcAvailable, releaseVlcPlanes } = vlcBackendFor(null);
