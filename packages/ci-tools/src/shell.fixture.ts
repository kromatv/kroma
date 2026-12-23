/** One command the code under test ran. */
export interface ShellCall {
  command: string;
  cwd: string | undefined;
  env: Record<string, string | undefined>;
}

/** What a command answers; everything left out is a quiet success. */
export interface ShellReply {
  exitCode?: number;
  stdout?: string;
  stderr?: string;
}

interface ShellOutput {
  exitCode: number;
  stdout: Buffer;
  stderr: Buffer;
  json: () => unknown;
}

interface ShellPromise extends Promise<ShellOutput> {
  cwd: (dir: string) => ShellPromise;
  env: (env: ShellCall['env']) => ShellPromise;
  quiet: () => ShellPromise;
  nothrow: () => ShellPromise;
  text: () => Promise<string>;
}

const words = (value: unknown): string => (Array.isArray(value) ? value.join(' ') : String(value));

function output({ exitCode = 0, stdout = '', stderr = '' }: ShellReply): ShellOutput {
  return {
    exitCode,
    stdout: Buffer.from(stdout),
    stderr: Buffer.from(stderr),
    json: () => JSON.parse(stdout),
  };
}

/** Stands in for Bun's `$`: records each command and answers it with `reply`. */
export class FakeShell {
  readonly calls: ShellCall[] = [];
  reply: (call: ShellCall) => ShellReply = () => ({});

  reset(): void {
    this.calls.length = 0;
    this.reply = () => ({});
  }

  commands(): string[] {
    return this.calls.map((call) => call.command);
  }

  readonly $ = (strings: TemplateStringsArray, ...values: unknown[]): ShellPromise => {
    const command = String.raw({ raw: strings }, ...values.map(words)).trim();
    const call: ShellCall = { command, cwd: undefined, env: {} };
    this.calls.push(call);
    return this.settle(call);
  };

  private settle(call: ShellCall): ShellPromise {
    let tolerant = false;
    const settled = Promise.resolve().then(() => {
      const answered = output(this.reply(call));
      if (answered.exitCode !== 0 && !tolerant) {
        throw new Error(`Failed with exit code ${answered.exitCode}`);
      }
      return answered;
    });
    const promise: ShellPromise = Object.assign(settled, {
      cwd: (dir: string) => {
        call.cwd = dir;
        return promise;
      },
      env: (env: ShellCall['env']) => {
        call.env = env;
        return promise;
      },
      quiet: () => promise,
      nothrow: () => {
        tolerant = true;
        return promise;
      },
      text: async () => (await settled).stdout.toString(),
    });
    return promise;
  }
}
