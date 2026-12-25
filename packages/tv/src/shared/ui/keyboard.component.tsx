import {
  SearchKeyboard as KitSearchKeyboard,
  UrlKeyboard as KitUrlKeyboard,
  type SearchKeyboardProps,
  type UrlKeyboardProps,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { useDevicePreferences } from '#tv/shared/settings/device-preferences';
import { useEnv } from '#tv/shared/providers/env';

type TvKeyboardProps<P> = Omit<P, 'letters' | 'physicalKeyboard' | 'size'>;

// Read once per mount: the keyboards render on every keystroke, and on an old webview the read
// blocks.
function useTvKeyboard() {
  const { physicalKeyboard } = useEnv();
  const { keyboard } = useDevicePreferences();
  const [letters] = useState(() => keyboard.get());
  return { letters, physicalKeyboard, size: 'tv' } as const;
}

export function SearchKeyboard(props: Readonly<TvKeyboardProps<SearchKeyboardProps>>) {
  const device = useTvKeyboard();
  return <KitSearchKeyboard {...props} {...device} />;
}

export function UrlKeyboard(props: Readonly<TvKeyboardProps<UrlKeyboardProps>>) {
  const device = useTvKeyboard();
  return <KitUrlKeyboard {...props} {...device} />;
}
