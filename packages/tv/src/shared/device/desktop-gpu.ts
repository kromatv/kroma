import { getTauri } from '#tv/shared/playback/engine';

export async function getGpuRendering(): Promise<boolean> {
  try {
    return (await getTauri()?.core.invoke('webview_gpu_get')) === true;
  } catch {
    return false;
  }
}

/** Relaunches: the renderer is picked before the webview initialises. */
export async function setGpuRendering(enabled: boolean): Promise<void> {
  const tauri = getTauri();
  if (!tauri) {
    return;
  }
  try {
    await tauri.core.invoke('webview_gpu_set', { enabled });
    await tauri.core.invoke('app_relaunch');
  } catch {
    /* the next toggle retries */
  }
}
