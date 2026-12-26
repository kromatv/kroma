import { defineCommand } from 'citty';
import { exitAfter } from '../exit-after';
import { dirsArg, list, text } from './args';

export const publish = defineCommand({
  meta: {
    name: 'publish',
    description: 'Release the module on GitHub and make its repository a registry.',
  },
  args: {
    dirs: dirsArg,
    repo: {
      type: 'string',
      valueHint: 'owner/name',
      description: 'The GitHub repository (default: the one origin points at)',
    },
    branch: {
      type: 'string',
      valueHint: 'name',
      description:
        'The branch that holds the registry (default: kroma-registry, or gh-pages when it already holds one)',
    },
    from: {
      type: 'string',
      valueHint: 'dir',
      description: 'Publish the bundles packed here instead of building',
    },
    'dry-run': {
      type: 'boolean',
      default: false,
      description: 'Build, read and print every step, release and push nothing',
    },
  },
  run: ({ args }) =>
    exitAfter(
      import('../commands/publish').then((m) =>
        m.publishCommand({
          dirs: list(args._),
          repo: text(args.repo),
          branch: text(args.branch),
          from: text(args.from),
          dryRun: args['dry-run'],
        }),
      ),
    ),
});
