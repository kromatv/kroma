import { defineCommand } from 'citty';
import { exitAfter } from '../exit-after';
import { serverArgs, text } from './args';

export const dev = defineCommand({
  meta: {
    name: 'dev',
    description: 'Build the module, install it on a server, and again on every save.',
  },
  args: {
    dir: {
      type: 'positional',
      required: false,
      description: 'The module directory (default: here)',
    },
    ...serverArgs,
    'server-bin': {
      type: 'string',
      valueHint: 'path',
      description: 'With no server running: the kroma-server binary to start (KROMA_SERVER_BIN)',
    },
    'server-image': {
      type: 'string',
      valueHint: 'image',
      description: 'With no server running: the Docker image to start instead',
    },
    'server-logs': {
      type: 'boolean',
      description: "Show the started server's whole log, not only what is about the module",
    },
  },
  run: ({ args }) =>
    exitAfter(
      import('../commands/dev').then((m) =>
        m.devCommand({
          dir: text(args.dir),
          server: text(args.server),
          token: text(args.token),
          serverBin: text(args['server-bin']),
          serverImage: text(args['server-image']),
          serverLogs: args['server-logs'],
        }),
      ),
    ),
});
