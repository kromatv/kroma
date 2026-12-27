import { defineCommand } from 'citty';
import { exitAfter } from '../exit-after';
import { text } from './args';

export const upgrade = defineCommand({
  meta: {
    name: 'upgrade',
    description:
      'Move to another version of the SDK, say what changed, and check the module on it.',
  },
  args: {
    to: {
      type: 'string',
      valueHint: 'version',
      default: 'latest',
      description: 'A version, or canary for the one built from main',
    },
    notes: {
      type: 'string',
      valueHint: 'file',
      description: 'Write what changed to this file too',
    },
  },
  run: ({ args }) =>
    exitAfter(
      import('../commands/upgrade').then((m) =>
        m.upgradeCommand({ to: args.to, notes: text(args.notes) }),
      ),
    ),
});
