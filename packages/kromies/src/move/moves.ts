import { breathe } from './breathe';
import { cheer } from './cheer';
import { dance } from './dance';
import type { Move } from './pose';
import { think } from './think';
import { wave } from './wave';

export const MOVES = { breathe, cheer, dance, think, wave } as const satisfies Record<string, Move>;

export type MoveName = keyof typeof MOVES;
