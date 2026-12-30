import { useState } from 'react';
import type { InstallerHost, InstallOutcome } from './types';

const SHORTEST_SHOW_MS = 2600;

export type Installation = 'waiting' | 'running' | InstallOutcome;

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/** One installation and how it goes. It lasts long enough to be seen. */
export function useInstallation(install: InstallerHost['install']) {
  const [installation, setInstallation] = useState<Installation>('waiting');
  const start = async () => {
    setInstallation('running');
    const [outcome] = await Promise.all([
      install().catch((): InstallOutcome => 'failed'),
      wait(SHORTEST_SHOW_MS),
    ]);
    setInstallation(outcome);
  };
  return { installation, start };
}
