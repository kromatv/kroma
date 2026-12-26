import { defineCommand } from 'citty';
import { exitAfter } from '../exit-after';
import { fromArg, registryOutArg, text } from './args';

export const release = defineCommand({
  meta: { name: 'release', description: 'Decide which packed modules publish on their own tags.' },
  args: {
    repo: {
      type: 'string',
      valueHint: 'owner/name',
      description: 'The GitHub repository (GITHUB_REPOSITORY)',
    },
    published: {
      type: 'string',
      valueHint: 'url|file',
      description: 'The live catalog to compare against',
    },
    'published-history': {
      type: 'string',
      valueHint: 'url|file',
      description: 'The version history to fold this run into',
    },
    from: fromArg,
    out: registryOutArg,
    'dry-run': { type: 'boolean', default: false, description: 'Decide and print, write nothing' },
    strict: {
      type: 'boolean',
      default: false,
      description: 'An unbumped changed module fails the run',
    },
    sign: {
      type: 'boolean',
      default: false,
      description: 'Sign the bundles packed here with your key (KROMA_SIGNING_KEY on CI)',
    },
    'sign-published': {
      type: 'boolean',
      default: false,
      description: 'Sign every published version that carries no signature too',
    },
  },
  run: ({ args }) =>
    exitAfter(
      import('../commands/release').then((m) =>
        m.releaseCommand({
          repo: text(args.repo),
          published: text(args.published),
          publishedHistory: text(args['published-history']),
          from: text(args.from),
          out: text(args.out),
          dryRun: args['dry-run'] === true,
          strict: args.strict === true,
          sign: args.sign === true,
          signPublished: args['sign-published'] === true,
        }),
      ),
    ),
});
