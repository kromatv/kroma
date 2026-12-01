import { defineCommand } from 'citty';
import { exitAfter } from '../exit-after';
import { dirsArg, list, text } from './args';

export const publish = defineCommand({
  meta: {
    name: 'publish',
    description: 'Release the module on GitHub and serve its registry from GitHub Pages.',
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
      description: 'The branch GitHub Pages serves the registry from (default: gh-pages)',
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
