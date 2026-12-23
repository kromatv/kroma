import type { Project } from '../project';
import { resolveServer, type Server, type ServerOptions, serverUrl } from '../server';
import { findRepo, findServer, type ThrowawayOptions } from './find-server';
import { type Io, systemIo } from './io';
import { createOwner, type Owner } from './owner';
import { EVERY_LINE, linesAbout } from './server-log';
import { type Address, startThrowaway } from './start';
import { webClient } from './web-client';

const LOOPBACK = new Map([
  ['localhost', '127.0.0.1'],
  ['127.0.0.1', '127.0.0.1'],
  ['[::1]', '::1'],
]);

export type DevServerOptions = ServerOptions &
  ThrowawayOptions & {
    /** Shows a throwaway server's whole log rather than the module's part. */
    serverLogs?: boolean;
  };

/** The server `kroma dev` talks to; `throwaway` when this run started it and
 *  stops it on the way out. `web` is where its web client opens, if anywhere. */
export interface DevServer extends Server {
  throwaway: boolean;
  web: string | null;
}

/** The server `kroma dev` installs on. A loopback `http` address nothing
 *  listens on gets a throwaway server, its owner signed in for this run only;
 *  any other address is `resolveServer`'s, login and all. */
export async function serverForDev(
  options: DevServerOptions,
  project: Pick<Project, 'dir' | 'manifest'>,
  io: Io = systemIo,
): Promise<DevServer> {
  const address = loopbackAddress(serverUrl(options));
  const repo = findRepo(project.dir);
  if (!address || (await io.listening(address.host, address.port))) {
    const server = resolveServer(options);
    return { ...server, throwaway: false, web: await webClient(server.url, repo, io) };
  }
  const launch = findServer(options, repo, (command) => io.onPath(command));
  const server = await startThrowaway(launch, address, io);
  server.echo(options.serverLogs ? EVERY_LINE : linesAbout(project.manifest.id));
  const owner = await createOwner(server.url, io);
  const web = await webClient(server.url, server.repo, io);
  const dev = { url: server.url, token: owner.token, throwaway: true, web };
  announce(dev, owner);
  return dev;
}

function loopbackAddress(url: string): Address | null {
  if (!URL.canParse(url)) {
    return null;
  }
  const parsed = new URL(url);
  const host = LOOPBACK.get(parsed.hostname);
  if (parsed.protocol !== 'http:' || !host) {
    return null;
  }
  const port = Number(parsed.port || 80);
  const authority = host.includes(':') ? `[${host}]:${port}` : `${host}:${port}`;
  return { url: `http://${authority}`, host, port };
}

function announce(server: DevServer, owner: Owner): void {
  console.log(`\nthrowaway server ready at ${server.url}; it and its data go when kroma dev stops`);
  console.log(`  ${opening(server)}`);
  console.log(`  sign in as ${owner.username}, password ${owner.password}\n`);
}

function opening({ url, web }: DevServer): string {
  if (!web) {
    return 'this server serves no web client';
  }
  const command = `KROMA_SERVER_URL=${url} bun run dev:web`;
  return web === url ? `open ${web}` : `for the web client, run \`${command}\` and open ${web}`;
}
