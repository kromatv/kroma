import { basename } from 'node:path';
import type { LogLine } from '../../../shared/run';
import { type Capability, readCapability } from './capability';
import {
  installCommands,
  launchCommands,
  PACKAGE_TEMP_DIR,
  PACKAGE_TEMP_DIR_QUERY,
  packageIdOf,
  remotePath,
  removeCommands,
  type Shapes,
  uninstallCommands,
} from './commands';
import { type ConnectionOptions, SDB_PORT, SdbConnection } from './connection';
import { describeResult, parseResult, type SdbResult } from './result';
import { type ShellOptions, shell } from './shell';
import { ServiceRefused } from './stream';
import { type PushOptions, pushFile } from './sync';

const ABSOLUTE_PATH = /^\/[A-Za-z0-9._/-]+$/;
const UNSUPPORTED =
  /(command not found|unknown command|not supported|invalid command|usage:|the device refused)/i;

export interface InstallOptions {
  appId: string;
  packageId?: string;
  type?: string;
  log?: LogLine;
  onProgress?: (sent: number, total: number) => void;
}

export interface SdbDevice {
  readonly host: string;
  readonly port: number;
  readonly banner: string;
  capability: () => Promise<Capability>;
  shell: (command: string, options?: ShellOptions) => Promise<string>;
  push: (localPath: string, remote: string, options?: PushOptions) => Promise<void>;
  install: (artifact: string, options: InstallOptions) => Promise<SdbResult>;
  launch: (appId: string) => Promise<SdbResult>;
  uninstall: (packageId: string) => Promise<SdbResult>;
  close: () => void;
}

/** Opens one device on its sdb port. Nothing else needs to be installed to reach it. */
export async function connect(
  host: string,
  port = SDB_PORT,
  options: ConnectionOptions = {},
): Promise<SdbDevice> {
  const connection = await SdbConnection.open(host, port, options);
  let capability: Capability | null = null;

  const capabilities = async () => {
    capability ??= await readCapability(connection);
    return capability;
  };

  return {
    host,
    port,
    banner: connection.banner,
    capability: capabilities,
    shell: (command, shellOptions) => shell(connection, command, shellOptions),
    push: (localPath, remote, pushOptions) => pushFile(connection, localPath, remote, pushOptions),
    launch: (appId) => attempt(connection, launchCommands(appId)),
    uninstall: (packageId) => attempt(connection, uninstallCommands(packageId)),
    close: () => connection.close(),

    async install(
      artifact,
      { appId, packageId = packageIdOf(appId), type = 'wgt', log, onProgress },
    ) {
      const directory = await temporaryDirectory(connection, await capabilities());
      const remote = remotePath(directory, basename(artifact));
      log?.(`pushing ${basename(artifact)} to ${remote}`);
      await pushFile(connection, artifact, remote, { onProgress });

      const result = await attempt(connection, installCommands(packageId, remote, type), log);
      await remove(connection, remote).catch(() => undefined);
      return result;
    },
  };
}

async function attempt(
  connection: SdbConnection,
  [command, ...others]: Shapes,
  log?: LogLine,
): Promise<SdbResult> {
  const first = await run(connection, command, log);
  if (settles(first)) {
    return first;
  }
  for (const other of others) {
    const result = await run(connection, other, log);
    if (settles(result)) {
      return result;
    }
  }
  return first;
}

async function run(connection: SdbConnection, command: string, log?: LogLine): Promise<SdbResult> {
  log?.(`> ${command}`);
  const result = await shell(connection, command).then(parseResult, refusedAs);
  log?.(describeResult(command, result));
  return result;
}

function settles({ verdict, output }: SdbResult): boolean {
  return verdict === 'success' || (verdict === 'failure' && !UNSUPPORTED.test(output));
}

async function remove(connection: SdbConnection, path: string): Promise<void> {
  for (const command of removeCommands(path)) {
    const result = parseResult(await shell(connection, command, { limit: 4096 }));
    if (result.verdict !== 'failure') {
      return;
    }
  }
}

function refusedAs(error: unknown): SdbResult {
  if (error instanceof ServiceRefused) {
    return { verdict: 'failure', code: null, output: error.message };
  }
  throw error;
}

async function temporaryDirectory(
  connection: SdbConnection,
  capability: Capability,
): Promise<string> {
  const advertised = capability.sdk_toolpath?.trim();
  if (advertised && ABSOLUTE_PATH.test(advertised)) {
    return advertised;
  }

  const queried = (await shell(connection, PACKAGE_TEMP_DIR_QUERY, { limit: 512 })).trim();
  return ABSOLUTE_PATH.test(queried) ? queried : PACKAGE_TEMP_DIR;
}
