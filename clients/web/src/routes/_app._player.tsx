import { classes, styles } from '@kromatv/ui/kit';
import { createFileRoute, Outlet } from '@tanstack/react-router';
import { FullscreenFrame } from '#web/features/playback/fullscreen-frame.component';
import { SCRIM_Z } from '#web/shared/ui/page/page';

export const Route = createFileRoute('/_app/_player')({
  beforeLoad: ({ context: { runtime } }) => runtime.ensureSession(),
  component: PlayerLayout,
});

const s = styles({
  over: { position: 'fixed', inset: 0, zIndex: SCRIM_Z, bg: 'black' },
});

function PlayerLayout() {
  return (
    <div className={classes(s.over)}>
      <FullscreenFrame>
        <Outlet />
      </FullscreenFrame>
    </div>
  );
}
