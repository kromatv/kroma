import { useDeviceStore } from '@kromatv/ui';
import { onPaper, useStyleRuntime, useTheme, writeMode } from '@kromatv/ui/kit';
import { type Href, router } from 'expo-router';
import { useEffect } from 'react';
import { Appearance, useColorScheme } from 'react-native';

const say = (text: string) =>
  fetch(`http://localhost:9191/note?${encodeURIComponent(text)}`).catch(() => null);

function obey(order: string): void {
  const [verb, path = '/'] = order.split(' ').slice(1);
  if (verb === 'go') {
    router.push(path as Href);
  } else if (verb === 'tab') {
    if (router.canDismiss()) {
      router.dismissAll();
    }
    setTimeout(() => router.navigate(path as Href), 1200);
  }
}

export function useLab(): void {
  const runtime = useStyleRuntime();
  const storage = useDeviceStore();
  const paper = onPaper(useTheme());
  const scheme = useColorScheme();
  useEffect(() => {
    say(`drawn paper=${paper} scheme=${scheme} mode=${runtime.mode()} asked=${Appearance.getColorScheme()}`);
  }, [paper, scheme, runtime]);
  useEffect(() => {
    const watch = Appearance.addChangeListener(({ colorScheme }) => say(`event ${colorScheme}`));
    const heard = runtime.onModeChange(() => say(`mode ${runtime.mode()}`));
    let last = '';
    const timer = setInterval(async () => {
      try {
        const order = await (await fetch(`http://localhost:9191/now?${Date.now()}`)).text();
        if (order !== last) {
          last = order;
          const [, mode] = / mode (dark|light)$/.exec(order) ?? [];
          if (mode) {
            writeMode(mode as 'dark', runtime, storage);
          }
          obey(order);
        }
      } catch {}
    }, 250);
    return () => {
      watch.remove();
      heard();
      clearInterval(timer);
    };
  }, [runtime, storage]);
}
