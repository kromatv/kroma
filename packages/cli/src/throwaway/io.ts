import { spawn, type SpawnOptions } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { connect } from 'node:net';
import { delimiter, join } from 'node:path';
import type { Readable } from 'node:stream';

/** The part of a child process a throwaway server reads and stops. */
export interface Spawned {
  stdout: Readable | null;
  stderr: Readable | null;
  kill(signal?: NodeJS.Signals): boolean;
  once(event: 'exit', listener: (code: number | null) => void): unknown;
  once(event: 'error', listener: (error: Error) => void): unknown;
}

/** Where a process hears it is asked to stop, and how it leaves. */
export interface Exits {
  once(event: NodeJS.Signals, listener: () => void): unknown;
  on(event: 'exit', listener: () => void): unknown;
  exit(code: number): void;
}

/** Everything a throwaway server touches outside this process, so a test can
 *  stand in for the network, the clock and the programs it runs. */
export interface Io {
  spawn(command: string, args: readonly string[], options: SpawnOptions): Spawned;
  fetch(url: string, init?: RequestInit): Promise<Response>;
  listening(host: string, port: number): Promise<boolean>;
  onPath(command: string): boolean;
  now(): number;
  sleep(ms: number): Promise<void>;
  exits: Exits;
}

export function listening(host: string, port: number): Promise<boolean> {
  const socket = connect({ host, port });
  const open = new Promise<boolean>((resolve) => {
    socket.once('connect', () => resolve(true));
    socket.once('error', () => resolve(false));
  });
  return open.finally(() => socket.destroy());
}

export function onPath(command: string): boolean {
  const dirs = (process.env.PATH ?? '').split(delimiter).filter(Boolean);
  return dirs.some((dir) =>
    [command, `${command}.exe`].some((name) => executable(join(dir, name))),
  );
}

function executable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export const systemIo: Io = {
  spawn: (command, args, options) => spawn(command, args, options),
  fetch: (url, init) => fetch(url, init),
  listening,
  onPath,
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  exits: process,
};
