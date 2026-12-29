import { webWindow } from '@kromatv/ui/kit';
import { mountRoot } from '@kromatv/ui/mount-root';
import { lazy, StrictMode, Suspense } from 'react';

import { muteTransitionEvents } from '#tv/app/mute-transition-events';
import { TvApp, type TvAppProps } from '#tv/app/tv-app.component';
import { type Demo, DemoProvider } from '#tv/shared/providers/demo';
import { openKeptSession } from '#tv/shared/providers/session-ahead';
import { BROWSER_PLAYBACK } from '#tv/features/playback/browser/browser-playback';

const Workbench = lazy(async () => ({
  default: (await import('#tv/workbench.component')).Workbench,
}));

function wantsWorkbench(): boolean {
  if (typeof location === 'undefined') {
    return false;
  }
  const params = new URLSearchParams(location.search);
  return params.has('workbench') || params.has('shot');
}

interface MountOptions extends Omit<TvAppProps, 'playback' | 'sessionAhead'> {
  /** Makes this app the public demo, which offers no other account or server. */
  demo?: Demo;
}

function television({ demo, ...props }: MountOptions) {
  const sessionAhead = openKeptSession(props.platform ?? 'TV');
  return (
    <DemoProvider value={demo}>
      <TvApp {...props} sessionAhead={sessionAhead} playback={BROWSER_PLAYBACK} />
    </DemoProvider>
  );
}

/** Mounts the TV app as the root; `?workbench` (or `?shot`) renders the design workbench. */
export function mountTv(options: MountOptions = {}): void {
  const win = webWindow();
  if (win) {
    muteTransitionEvents(win);
  }
  mountRoot(
    <StrictMode>
      {wantsWorkbench() ? (
        <Suspense fallback={null}>
          <Workbench />
        </Suspense>
      ) : (
        television(options)
      )}
    </StrictMode>,
  );
}
