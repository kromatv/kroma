import type { Spawned } from './io';
import type { Shows } from './server-log';

const TAIL_LINES = 30;
const NO_LINE: Shows = () => false;

/** A running server process: whether it ended, its last lines of output, and
 *  from when on the lines `shows` picks also go to the terminal. */
export interface Watched {
  readonly ended: Promise<void>;
  hasEnded(): boolean;
  kill(signal: NodeJS.Signals): void;
  tail(): string;
  echo(shows: Shows): void;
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
  let partial = '';
  let shows = NO_LINE;
  return {
    keep: (chunk: Buffer | string) => {
      const text = `${partial}${String(chunk)}`;
      const said = text.split('\n').slice(0, -1);
      partial = text.slice(text.lastIndexOf('\n') + 1);
      lines.push(...said.filter(Boolean));
      lines.splice(0, Math.max(0, lines.length - TAIL_LINES));
      for (const line of said.filter(shows)) {
        process.stderr.write(`${line}\n`);
      }
    },
    text: () => [...lines, partial].filter(Boolean).join('\n'),
    echo: (picks: Shows) => {
      shows = picks;
    },
  };
}
