import { defineCommand } from 'citty';
import { exitAfter } from '../exit-after';
import { list } from './args';

export const test = defineCommand({
  meta: { name: 'test', description: "Run a module's tests, or the ones whose name holds a word." },
  args: {
    args: {
      type: 'positional',
      required: false,
      description: 'Module directories, then words a test name must hold',
    },
  },
  run: ({ args }) =>
    exitAfter(import('../commands/test').then((m) => m.testCommand({ args: list(args._) }))),
});
