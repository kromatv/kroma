import { whenAnswered } from '@kromatv/core/react';
import { useEffect, useState } from 'react';
import { readAppIcon, showAppIcon } from './app-icon.ts';
import type { AppIconId } from './icons.ts';

/** The app's icon on this device, and what changes it. `icon` is null until the system has said. */
export function useAppIcon() {
  const [icon, setIcon] = useState<AppIconId | null>(null);
  const [isRefused, setIsRefused] = useState(false);

  useEffect(() => whenAnswered(readAppIcon(), setIcon), []);

  const change = async (next: AppIconId) => {
    setIcon(next);
    setIsRefused(false);
    try {
      await showAppIcon(next);
    } catch {
      setIsRefused(true);
      setIcon(await readAppIcon());
    }
  };

  return { icon, isRefused, change };
}
