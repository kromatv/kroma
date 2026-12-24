import { useDeviceStore } from '@kromatv/ui';
import { useStyleRuntime, writeMode } from '@kromatv/ui/kit';
import { type Href, router } from 'expo-router';
import { useEffect } from 'react';

export const labScroller: { current: any } = { current: null };
export const homeScroller: { current: any } = { current: null };

export function useLab(): void {
  const runtime = useStyleRuntime();
  const storage = useDeviceStore();
  useEffect(() => {
    let last = '';
    const obey = (order: string) => {
      const [, verb, rest = ''] = /^\S+ (\S+) ?(.*)$/.exec(order) ?? [];
      if (verb === 'tab') {
        if (router.canDismiss()) router.dismissAll();
        router.navigate(rest as Href);
      }
      if (verb === 'go') router.push(rest as Href);
      if (verb === 'mode') writeMode(rest as 'dark', runtime, storage);
      if (verb === 'veil') (globalThis as any).__veil = JSON.parse(rest);
      if (verb === 'home') homeScroller.current?.scrollTo({ y: Number(rest), animated: true });
      if (verb === 'scroll') {
        const y = Number(rest);
        const at = labScroller.current;
        at?.scrollTo ? at.scrollTo({ y, animated: true }) : at?.scrollToOffset?.({ offset: y, animated: true });
      }
    };
    const timer = setInterval(async () => {
      try {
        const order = await (await fetch(`http://localhost:9191/page?${Date.now()}`)).text();
        if (order !== last) {
          last = order;
          obey(order.trim());
        }
      } catch {}
    }, 250);
    return () => clearInterval(timer);
  }, [runtime, storage]);
}
