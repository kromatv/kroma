const DEMO = {
  server: 'https://demo.kroma.tv',
  account: 'KROMA Demo',
  password: 'KROMA Demo',
};

const PLATFORMS = ['tizen', 'webos'] as const;

export type Platform = (typeof PLATFORMS)[number];

export type SignIn = Readonly<typeof DEMO>;

interface SimulatorFlags {
  readonly platform: Platform;
  readonly signIn: SignIn | null;
  readonly instance: readonly string[];
  readonly run: readonly string[];
}

const USAGE = `usage: bun run simulate:<tizen|webos> [flags] [simulator run flags]

  --server <url>       the KROMA server to sign in to (default: the public demo)
  --account <name>     the account's name or email
  --password <secret>  its password, or KROMA_PASSWORD
  --keep-session       leave the simulated TV signed in as it is
  --instance <name>    a second TV beside the default one

The rest goes to \`rn-tv <platform> simulator run\`, such as --bundle <file> or --no-logs.`;

function valueAfter(args: readonly string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  return index === -1 ? undefined : args[index + 1];
}

function without(args: readonly string[], flags: readonly string[]): string[] {
  return args.filter((arg, index) => {
    const before = args[index - 1];
    return !flags.includes(arg) && (before === undefined || !flags.includes(before));
  });
}

function signInOf(args: readonly string[], password: string | undefined): SignIn {
  const server = valueAfter(args, '--server');
  if (server === undefined) {
    return DEMO;
  }
  const account = valueAfter(args, '--account');
  const secret = valueAfter(args, '--password') ?? password;
  if (account === undefined || secret === undefined) {
    throw new Error(`--server needs --account and --password\n\n${USAGE}`);
  }
  return { server, account, password: secret };
}

/** What `args` ask for: which TV, who signs in on it, and the flags its simulator takes. */
export function simulatorFlags(args: readonly string[], password?: string): SimulatorFlags {
  const platform = PLATFORMS.find((name) => name === args[0]);
  if (platform === undefined) {
    throw new Error(USAGE);
  }
  const flags = args.slice(1);
  const kept = flags.filter((flag) => flag !== '--keep-session');
  const instance = valueAfter(kept, '--instance');
  return {
    platform,
    signIn: kept.length === flags.length ? signInOf(kept, password) : null,
    instance: instance === undefined ? [] : ['--instance', instance],
    run: without(kept, ['--server', '--account', '--password']),
  };
}
