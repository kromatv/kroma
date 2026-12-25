/** What a command does for one word that may follow its name. */
export type Verb = (argv: string[]) => Promise<void> | void;

/** Runs the verb `argv` opens with on the rest of it, and refuses any other with `usage`. */
export async function runVerb(
  verbs: ReadonlyMap<string, Verb>,
  usage: string,
  argv: string[],
): Promise<void> {
  const [verb, ...rest] = argv;
  const run = verbs.get(verb ?? '');
  if (!run) {
    throw new Error(usage);
  }
  await run(rest);
}
