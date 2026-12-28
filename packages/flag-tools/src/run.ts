import {
  listCommand,
  releaseCommand,
  removeCommand,
  syncCommand,
  whereCommand,
} from './commands.ts';
import type { Context } from './context.ts';
import { newCommand } from './new-command.ts';

type Command = (context: Context, args: string[]) => number;

const COMMANDS = new Map<string, Command>([
  ['list', listCommand],
  ['new', newCommand],
  ['where', whereCommand],
  ['release', releaseCommand],
  ['rm', removeCommand],
  ['sync', syncCommand],
]);

const USAGE = `usage: bun run flags [command]

  list            every flag, what it is and how often the code asks for it
  new [<key> "<name>" "<what it does>"]
                  create a flag everywhere it has to exist; asks for what the
                  command line leaves out             --fr, --fr-hint, --released
  where <key>     every line that asks for it
  release <key>   the beta is over: on for everyone
  rm <key>        the feature stays, its flag goes
  sync            write the server's list again, after a merge

docs/feature-flags.md says how to use one.`;

/** Runs one command, `list` when none is named, and returns the exit code. */
export function run([name = 'list', ...args]: readonly string[], context: Context): number {
  if (name === 'help' || name === '--help') {
    context.print(USAGE);
    return 0;
  }
  const command = COMMANDS.get(name);
  if (!command) {
    throw new Error(`unknown command '${name}'\n\n${USAGE}`);
  }
  return command(context, args);
}
