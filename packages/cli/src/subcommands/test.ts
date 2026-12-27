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
    rust: {
      type: 'boolean',
      default: true,
      description: 'Run the cargo tests',
      negativeDescription: "Run the page's tests alone",
    },
    component: {
      type: 'boolean',
      default: false,
      description: 'Run the cargo tests alone, as the component a server runs',
    },
  },
  run: ({ args }) =>
    exitAfter(
      import('../commands/test').then((m) =>
        m.testCommand({ args: list(args._), rust: args.rust, component: args.component }),
      ),
    ),
});
