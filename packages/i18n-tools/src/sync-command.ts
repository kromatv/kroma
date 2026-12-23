import type { Context } from './context.ts';
import { syncSet } from './edit.ts';
import { writeTypes } from './types.ts';

export function sync(context: Context, _args: string[]): number {
  const { sets, print } = context;
  let moved = 0;
  for (const set of sets) {
    const { mirrored, locked } = syncSet(set);
    for (const locale of mirrored) {
      print(`${set.name}  ${locale}: files follow ${set.project.source}`);
    }
    for (const locale of locked) {
      print(`${set.name}  ${locale}: lock updated`);
    }
    moved += mirrored.length + locked.length;
  }
  writeTypes(sets);
  if (moved === 0) {
    print('Already in sync.');
  }
  return 0;
}

/** Bring everything in line without a word, after a command that wrote. */
export function syncQuietly(context: Context): void {
  sync({ ...context, print: () => {} }, []);
}
