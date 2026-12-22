import { sealPush } from '@kromatv/client/notifications';
import { useEffect } from 'react';
import { webPush } from '#web/shared/lib/device/push';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** Agrees on a key for a browser that turned push on before it could, so its
 *  pushes are sealed from then on. Mounted once, inside the signed-in app. */
export function SealPush(): null {
  const { client } = useWebRuntime();
  useEffect(() => {
    sealPush(webPush, client).catch(() => undefined);
  }, [client]);
  return null;
}
