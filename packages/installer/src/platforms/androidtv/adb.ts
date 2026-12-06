import { rememberedSets } from '../../install/remembered';
import type { Runtime } from '../../shared/television';
import { AdbConnection } from './adb/connection';
import { shell } from './adb/install-apk';
import { existingAdbKeys } from './adb/key';
import { androidProps, androidRuntime } from './runtime';

const CONNECT_TIMEOUT_MS = 5000;
const WEBVIEW_PACKAGE = 'com.google.android.webview';
const TV_FEATURE = 'android.software.leanback';

export interface AdbDevice {
  runtime: Runtime | null;
  model: string;
  vendor: string;
  tv: boolean;
}

async function installedOn(host: string): Promise<boolean> {
  const sets = await rememberedSets();
  return sets.some((set) => set.host === host && set.platform === 'androidtv');
}

/**
 * What a set answers over adb, or null when this computer never installed
 * KROMA on it, it refused the connection or it trusts none of this computer's
 * keys. A scan offers a key to no other set and never asks a TV to trust one,
 * so it shows no prompt, and never fails over a set that will not talk.
 */
export async function adbDevice(host: string, port: number): Promise<AdbDevice | null> {
  if (!(await installedOn(host))) {
    return null;
  }
  const keys = await existingAdbKeys();
  if (keys.length === 0) {
    return null;
  }

  let connection: AdbConnection | null = null;
  try {
    connection = await AdbConnection.open(host, port, { keys, timeoutMs: CONNECT_TIMEOUT_MS });
    const printed = androidProps(await shell(connection, 'getprop'));
    const webview = await shell(connection, `dumpsys package ${WEBVIEW_PACKAGE}`);
    const leanback = await shell(connection, `cmd package has-feature ${TV_FEATURE}`);
    return {
      runtime: androidRuntime(printed, webview),
      model: printed['ro.product.model'] ?? '',
      vendor: printed['ro.product.manufacturer'] ?? '',
      tv: leanback.trim() === 'true',
    };
  } catch {
    return null;
  } finally {
    connection?.close();
  }
}
