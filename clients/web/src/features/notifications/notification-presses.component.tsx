import { NotificationId } from '@kromatv/client/notifications';
import { useRouter } from '@tanstack/react-router';
import { useEffect, useEffectEvent } from 'react';
import { z } from 'zod';
import type { Press } from '#web/features/notifications/press-notification';
import { usePressFlow } from '#web/features/notifications/use-press.hook';
import { PRESS_MESSAGE, pressFromHash } from '#web/shared/lib/device/push-press';

const PressMessage = z.object({
  type: z.literal(PRESS_MESSAGE),
  id: NotificationId,
  action: z.string().nonempty(),
});

/** The press a tab's address carries, with its id checked. */
export function addressPress(hash: string): Press | undefined {
  const raw = pressFromHash(hash);
  const id = NotificationId.safeParse(raw?.id);
  return raw && id.success ? { id: id.data, action: raw.action } : undefined;
}

/** The press a service worker message carries. */
export function messagePress(data: unknown): Press | undefined {
  const message = PressMessage.safeParse(data);
  return message.success ? { id: message.data.id, action: message.data.action } : undefined;
}

type Flow = (press: Press) => Promise<void>;

function useAddressPress(flow: Flow) {
  const router = useRouter();
  const take = useEffectEvent((press: Press) => void flow(press));
  useEffect(() => {
    const { pathname, search, hash } = window.location;
    const press = addressPress(hash);
    if (press) {
      router.history.replace(pathname + search);
      take(press);
    }
  }, [router]);
}

function useWorkerPresses(flow: Flow) {
  const take = useEffectEvent((press: Press) => void flow(press));
  useEffect(() => {
    const worker = 'serviceWorker' in navigator ? navigator.serviceWorker : undefined;
    const onMessage = (event: MessageEvent) => {
      const press = messagePress(event.data);
      if (press) {
        event.ports[0]?.postMessage('taken');
        take(press);
      }
    };
    worker?.addEventListener('message', onMessage);
    return () => worker?.removeEventListener('message', onMessage);
  }, []);
}

/** Takes the presses a web push's buttons hand this tab: posted by the service
 *  worker to a tab already open, or carried in the address of one it opened.
 *  Mounted once, inside the signed-in app. */
export function NotificationPresses(): null {
  const flow = usePressFlow();
  useAddressPress(flow);
  useWorkerPresses(flow);
  return null;
}
