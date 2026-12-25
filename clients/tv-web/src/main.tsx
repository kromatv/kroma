import '@kromatv/ui/css/tv';
import { mountTv } from '@kromatv/tv/mount';
import { installStage } from '@kromatv/tv/stage';
import { enterDemo } from './demo-session';

installStage();

const demo = import.meta.env.PROD ? { reopen: () => location.reload() } : undefined;

if (demo) {
  await enterDemo();
}

// `Desktop` gives a real pointer and fields to type in; the arrow keys drive the same navigator.
mountTv({ platform: 'Desktop', demo });
