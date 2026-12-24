import { useStyleRuntime } from '@kromatv/ui/kit';
import { type Href, router } from 'expo-router';
import { useEffect } from 'react';

function obey(order: string): void {
  const [verb, path = '/'] = order.split(' ').slice(1);
  if (verb === 'go') {
    router.push(path as Href);
  } else if (verb === 'tab') {
    if (router.canDismiss()) {
      router.dismissAll();
    }
    setTimeout(() => router.navigate(path as Href), 1200);
  } else if (verb === 'back') {
    router.back();
  }
}

export function useLab(): void {
  const runtime = useStyleRuntime();
  useEffect(() => {
    let last = '';
    const timer = setInterval(async () => {
      try {
        const order = await (await fetch(`http://localhost:9191/now?${Date.now()}`)).text();
        if (order !== last) {
          last = order;
          if (order.includes(' mode ')) {
            runtime.setMode('light');
          }
          obey(order);
        }
      } catch {}
    }, 250);
    return () => clearInterval(timer);
  }, [runtime]);
}
