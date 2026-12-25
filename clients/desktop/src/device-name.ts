import { type DeviceNameSource, lateDeviceName } from '@kromatv/tv';
import { invoke } from '@tauri-apps/api/core';
import { z } from 'zod';

const Answer = z.string().nullable();

export function desktopDeviceName(): DeviceNameSource {
  const source = lateDeviceName();
  invoke('device_name')
    .then((answer) => source.found(Answer.safeParse(answer).data))
    .catch(() => undefined);
  return source;
}
