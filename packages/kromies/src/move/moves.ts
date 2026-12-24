import { breathe } from './breathe';
import { cheer } from './cheer';
import { dance } from './dance';
import { BORROWED } from './emotes/borrowed';
import { CAPERS } from './emotes/capers';
import { DANCES } from './emotes/dances';
import { JOYS } from './emotes/joys';
import { PASTIMES } from './emotes/pastimes';
import { SORROWS } from './emotes/sorrows';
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
  ...JOYS,
  ...DANCES,
  ...BORROWED,
  ...PASTIMES,
  ...SORROWS,
  ...CAPERS,
} as const satisfies Record<string, Move>;

export type MoveName = keyof typeof MOVES;
