import type { Exits } from './io';

const SIGNALS: readonly [NodeJS.Signals, number][] = [
  ['SIGINT', 130],
  ['SIGTERM', 143],
  ['SIGHUP', 129],
];

export interface Stoppable {
  stop(): Promise<void>;
  stopNow(): void;
}

/** Stops the server when this process is asked to stop, then leaves with the
 *  signal's exit code. Leaving any other way kills it on the way out. */
export function stopOnExit(server: Stoppable, exits: Exits): void {
  for (const [signal, code] of SIGNALS) {
    exits.once(signal, () => {
      void stopThenLeave(server, exits, code);
    });
  }
  exits.on('exit', () => server.stopNow());
}

async function stopThenLeave(server: Stoppable, exits: Exits, code: number): Promise<void> {
  console.log('\nstopping the throwaway server');
  try {
    await server.stop();
  } finally {
    exits.exit(code);
  }
}
