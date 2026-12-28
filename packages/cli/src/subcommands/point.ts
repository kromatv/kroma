import { defineCommand } from 'citty';
import { exitAfter } from '../exit-after';
import { text } from './args';

const add = defineCommand({
  meta: {
    name: 'add',
    description:
      "Pin a copy of a definer's point contract in points/, and print the manifest entries.",
  },
  args: {
    definer: {
      type: 'positional',
      required: true,
      description: 'The module that defines the points (tv.kroma.torrents), or core',
    },
    from: {
      type: 'string',
      valueHint: 'path|url',
      description: 'Take the contract from this file or https URL, not from the SDK or the catalog',
    },
  },
  run: ({ args }) =>
    exitAfter(
      import('../commands/point').then((m) =>
        m.pointAdd({ definer: args.definer, from: text(args.from) }),
      ),
    ),
});

const sync = defineCommand({
  meta: {
    name: 'sync',
    description:
      'Refresh every pinned contract from its definer; a breaking refresh needs --major.',
  },
  args: {
    major: {
      type: 'boolean',
      default: false,
      description: 'Take a breaking refresh and print the majors module.json moves to',
    },
  },
  run: ({ args }) =>
    exitAfter(import('../commands/point').then((m) => m.pointSync({ major: args.major }))),
});

export const point = defineCommand({
  meta: {
    name: 'point',
    description: 'Pin and refresh the contracts of the points a module speaks.',
  },
  subCommands: { add, sync },
});
