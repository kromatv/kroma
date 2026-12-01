import type { Spawned } from './io';

const TAIL_LINES = 30;

/** A running server process: whether it ended, its last lines of output, and
 *  from when on that output also goes to the terminal. */
export interface Watched {
  readonly ended: Promise<void>;
  hasEnded(): boolean;
  kill(signal: NodeJS.Signals): void;
  tail(): string;
  echo(): void;
}

/** Resolves with the exit code, or `null` when the program could not start or
 *  was killed by a signal. */
export function exitOf(child: Spawned): Promise<number | null> {
  return new Promise((resolve) => {
    child.once('exit', (code) => resolve(code));
    child.once('error', () => resolve(null));
  });
}

export function watchProcess(child: Spawned): Watched {
  const log = logTail();
  child.stdout?.on('data', log.keep);
  child.stderr?.on('data', log.keep);
  child.once('error', (error) => log.keep(error.message));
  let ended = false;
  const done = exitOf(child).then(() => {
    ended = true;
  });
  return {
    ended: done,
    hasEnded: () => ended,
    kill: (signal) => {
      if (!ended) {
        child.kill(signal);
      }
    },
    tail: log.text,
    echo: log.echo,
  };
}

function logTail() {
  const lines: string[] = [];
  let echoing = false;
  return {
    keep: (chunk: Buffer | string) => {
      lines.push(...String(chunk).split('\n').filter(Boolean));
      lines.splice(0, Math.max(0, lines.length - TAIL_LINES));
      if (echoing) {
        process.stderr.write(chunk);
      }
    },
    text: () => lines.join('\n'),
    echo: () => {
      echoing = true;
    },
  };
}
