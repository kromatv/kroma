import { useT } from '@kromatv/module-sdk';
import type { BinState } from './api.gen';

/** Why `bin` cannot be used, in words, `null` when it can. */
export function useBinProblem({ problem, folder, library }: Readonly<BinState>): string | null {
  const t = useT();
  return problem
    ? t(`cleanup.bin.${problem}`, { folder: folder ?? '', library: library ?? '' })
    : null;
}
