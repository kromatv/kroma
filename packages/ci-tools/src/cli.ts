const COMMANDS = {
  lanes: async (args: string[]) => (await import('./lanes/lanes-command')).main(args),
  required: async () => (await import('./lanes/required-command')).main(),
  typecheck: async (args: string[]) => (await import('./checks/typecheck')).main(args),
  test: async (args: string[]) => (await import('./checks/test')).main(args),
  rust: async (args: string[]) => (await import('./rust/rust')).main(args),
  lcov: async (args: string[]) => (await import('./checks/lcov-command')).main(args),
  build: async (args: string[]) => (await import('./checks/build')).main(args),
  version: async (args: string[]) => (await import('./release/version')).main(args),
  canary: async (args: string[]) => (await import('./channels/canary-command')).main(args),
  testflight: async (args: string[]) =>
    (await import('./testflight/testflight-command')).main(args),
  'app-store': async (args: string[]) => (await import('./app-store/app-store-command')).main(args),
  'play-store': async (args: string[]) =>
    (await import('./play-store/play-store-command')).main(args),
  'desktop-feed': async (args: string[]) =>
    (await import('./channels/desktop-feed-command')).main(args),
  changelog: async (args: string[]) => (await import('./release/changelog-command')).main(args),
  notes: async (args: string[]) => (await import('./notes/notes-command')).main(args),
  cache: async (args: string[]) => (await import('./runner/cache')).main(args),
  tools: async (args: string[]) => (await import('./runner/tools')).main(args),
  unstarted: async () => (await import('./runner/unstarted')).main(),
  sonar: async (args: string[]) => (await import('./checks/sonar')).main(args),
  snyk: async (args: string[]) => (await import('./audit/snyk')).main(args),
  advisories: async () => (await import('./audit/advisories-command')).main(),
  sdk: async (args: string[]) => (await import('./sdk/sdk-command')).main(args),
  npm: async (args: string[]) => (await import('./npm/npm-command')).main(args),
  embeds: async () => (await import('./lanes/embeds-command')).main(),
  schema: async (args: string[]) => (await import('./schema/schema-command')).main(args),
  'modules-history': async (args: string[]) =>
    (await import('./release/modules-history-command')).main(args),
};

type Command = keyof typeof COMMANDS;

const isCommand = (v: string | undefined): v is Command => v !== undefined && v in COMMANDS;

const [name, ...rest] = process.argv.slice(2);

if (!isCommand(name)) {
  console.error(name ? `unknown command '${name}'` : 'usage: bun run ci <command>');
  console.error(`commands: ${Object.keys(COMMANDS).join(', ')}`);
  process.exit(1);
}

try {
  await COMMANDS[name](rest);
} catch (err) {
  console.error(`::error::${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

export {};
