import '@kromatv/ui/css/tv';
import { mountTv } from '@kromatv/tv/mount';
import { installStage } from '@kromatv/tv/stage';
import { desktopDeviceName } from './device-name';
import { startGamepadBridge } from './gamepad';
import { keepStore } from './keep-store';
import { tauriInvoke } from './tauri-invoke';
import { startUpdater } from './updater';
import { installVideoHole, nativePlane } from './video-hole';

const fixedScreen = nativePlane();
installStage();

// The Deck is driven by a gamepad, not a remote.
startGamepadBridge();

mountTv({ platform: 'Desktop', deviceName: desktopDeviceName() });

// Linux draws the picture on an mpv plane cut into the page: WebKitGTK never lets a pixel through
// by itself.
installVideoHole();

// Disarms the crash guard of this start (src-tauri/src/webview_gpu.rs). The command exists on
// Linux only.
if (fixedScreen) {
  tauriInvoke()?.('webview_boot_ok').catch(() => undefined);
}

keepStore();
startUpdater();
