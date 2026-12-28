import { defineCommand } from 'citty';
import { exitAfter } from '../exit-after';
import { text } from './args';

export const init = defineCommand({
  meta: {
    name: 'init',
    description: 'Start a repository that holds several modules; `kroma create` adds one to it.',
  },
  args: {
    dir: {
      type: 'positional',
      required: false,
      description: 'Where to start it (default: this folder)',
    },
    install: {
      type: 'boolean',
      default: true,
      description: 'Run bun install afterwards',
      negativeDescription: 'Skip bun install',
    },
  },
  run: ({ args }) =>
    exitAfter(
      import('../commands/init').then((m) =>
        m.initCommand({ dir: text(args.dir), install: args.install }),
      ),
    ),
});
