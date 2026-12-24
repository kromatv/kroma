import '@kromatv/ui/css/tv';
import { mountTv } from '@kromatv/tv/mount';
import { installStage } from '@kromatv/tv/stage';
import { enterDemo } from './demo-session';

// The 10-foot layout is fixed-px against a 1920-wide canvas, so a browser window
// gets that canvas scaled to its width rather than the raw pixels. See ./stage.
installStage();

const demo = import.meta.env.PROD ? { reopen: () => location.reload() } : undefined;

if (demo) {
  await enterDemo();
}

// A browser is a desktop input environment, not a television: `Desktop` is what
// arms the real mouse pointer and the typeable text fields (see @kromatv/tv
// providers/env). Arrow keys + Enter still drive the same spatial navigator, so
// a remote-shaped browser (a TV stick, a Chromecast keyboard) works too.
mountTv({ platform: 'Desktop', demo });
