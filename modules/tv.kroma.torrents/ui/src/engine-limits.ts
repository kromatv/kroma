import type { LimitsView } from './api.gen';

/** What the engine reads as "no limit". */
export const UNLIMITED = 0;

export const NO_LIMITS: LimitsView = {
  downKbps: UNLIMITED,
  upKbps: UNLIMITED,
  maxActive: UNLIMITED,
};

const DEFAULT_RATE_KBPS = 5120;
const DEFAULT_PARALLEL = 3;

/** Every limit the engine takes, with the number each starts from once it is
 *  set. */
export const CEILINGS = [
  {
    field: 'downKbps',
    labelKey: 'downloads.limitDown',
    unitKey: 'downloads.unitKbps',
    whenOn: DEFAULT_RATE_KBPS,
  },
  {
    field: 'upKbps',
    labelKey: 'downloads.limitUp',
    unitKey: 'downloads.unitKbps',
    whenOn: DEFAULT_RATE_KBPS,
  },
  {
    field: 'maxActive',
    labelKey: 'downloads.limitParallel',
    unitKey: 'downloads.unitAtOnce',
    whenOn: DEFAULT_PARALLEL,
  },
] as const;

/** The limit typed in a field, whatever else was typed with its digits. */
export function limitIn(text: string): number {
  return Number(text.replace(/\D/g, ''));
}
