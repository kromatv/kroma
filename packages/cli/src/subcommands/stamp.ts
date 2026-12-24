import { defineCommand } from 'citty';
import { exitAfter } from '../exit-after';
import { dirsArg, list, text } from './args';

export const stamp = defineCommand({
  meta: {
    name: 'stamp',
    description:
      'Build every module at the version its release takes: the published one, or the next where its bundle moved.',
  },
  args: {
    dirs: dirsArg,
    published: {
      type: 'string',
      valueHint: 'url|file',
      description: 'The live catalog to start from (default: https://modules.kroma.tv)',
    },
    out: {
      type: 'string',
      valueHint: 'dir',
      description: 'Output directory (default: dist/modules)',
    },
  },
  run: ({ args }) =>
    exitAfter(
      import('../commands/stamp').then(async (m) => {
        await m.stampCommand({
          dirs: list(args._),
          published: text(args.published),
          out: text(args.out),
        });
        return 0;
      }),
    ),
});
