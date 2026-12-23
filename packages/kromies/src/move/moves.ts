import { breathe } from './breathe';
import { cheer } from './cheer';
import { dance } from './dance';
import { groove } from './groove';
import { hail } from './hail';
import { juggle } from './juggle';
import { lounge } from './lounge';
import { marvel } from './marvel';
import { nap } from './nap';
import type { Move } from './pose';
import { sit } from './sit';
import { think } from './think';
import { wave } from './wave';

export const MOVES = {
  breathe,
  cheer,
  dance,
  groove,
  hail,
  juggle,
  lounge,
  marvel,
  nap,
  sit,
  think,
  wave,
} as const satisfies Record<string, Move>;

export type MoveName = keyof typeof MOVES;
