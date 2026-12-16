import type { createFocusProbe } from '../focus/focus-here';
import type { createFocusMirror } from '../focus/focus-mirror';
export interface RemoteTransportOptions {
  enabled: boolean;
  probe: ReturnType<typeof createFocusProbe>;
  mirror: ReturnType<typeof createFocusMirror>;
}
