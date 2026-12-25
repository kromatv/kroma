import { type BinState, useBin } from './api.gen';
import { usePoll } from './use-poll.hook';

/** The recycle bin, followed while the server opens the folder just chosen. */
export function useLiveBin(): BinState {
  const bin = useBin();
  usePoll(bin.problem === 'opening' ? '/bin' : null);
  return bin;
}
