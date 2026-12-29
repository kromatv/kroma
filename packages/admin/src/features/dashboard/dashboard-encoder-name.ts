import type { Translate } from '@kromatv/i18n';

const BRANDS = new Map([
  ['videotoolbox', 'VideoToolbox'],
  ['qsv', 'Quick Sync'],
  ['vaapi', 'VA-API'],
  ['nvenc', 'NVENC'],
  ['v4l2m2m', 'V4L2'],
]);

const EFFORTS = new Map<string, 'admin.tcEffortQuality' | 'admin.tcEffortRealtime'>([
  ['quality', 'admin.tcEffortQuality'],
  ['realtime', 'admin.tcEffortRealtime'],
]);

/** The encoder a transcode runs on as a reader names it: the processor in their
 *  language for `software`, a device under its maker's name, an id the console
 *  does not know as the server sent it. */
export function encoderName(accel: string, t: Translate): string {
  return accel === 'software' ? t('admin.cpu') : (BRANDS.get(accel) ?? accel);
}

/** KROMA's own engine, which runs inside the server and starts no process. */
export const KV1 = 'kv1';

/** What makes a conversion, under the name a reader knows it by. */
export function engineName(engine: string): string {
  return engine === KV1 ? 'KV1' : engine;
}

/** The tier a processor encodes at, in the reader's language. */
export function effortName(effort: string, t: Translate): string {
  const key = EFFORTS.get(effort);
  return key ? t(key) : effort;
}
