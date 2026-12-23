import { breathe } from './breathe';
import { cheer } from './cheer';
import { dance } from './dance';
import { juggle } from './juggle';
import type { Move } from './pose';
import { sit } from './sit';
import { think } from './think';
import { wave } from './wave';

export const MOVES = { breathe, cheer, dance, juggle, sit, think, wave } as const satisfies Record<
  string,
  Move
>;

export type MoveName = keyof typeof MOVES;
