import { resolveServer, type Server, type ServerOptions, serverUrl } from '../server';
import { findRepo, findServer, type ThrowawayOptions } from './find-server';
import { type Io, systemIo } from './io';
import { createOwner, type Owner } from './owner';
import { type Address, startThrowaway, type Throwaway } from './start';

const LOOPBACK = new Map([
  ['localhost', '127.0.0.1'],
  ['127.0.0.1', '127.0.0.1'],
  ['[::1]', '::1'],
]);

const WEB_DEV_PORT = 3000;

export type DevServerOptions = ServerOptions & ThrowawayOptions;

/** The server `kroma dev` talks to; `throwaway` when this run started it and
 *  stops it on the way out. */
export interface DevServer extends Server {
  throwaway: boolean;
}

/** The server `kroma dev` installs on. A loopback `http` address nothing
 *  listens on gets a throwaway server, its owner signed in for this run only;
 *  any other address is `resolveServer`'s, login and all. */
export async function serverForDev(
  options: DevServerOptions,
  projectDir: string,
  io: Io = systemIo,
): Promise<DevServer> {
  const address = loopbackAddress(serverUrl(options));
  if (!address || (await io.listening(address.host, address.port))) {
    return { ...resolveServer(options), throwaway: false };
  }
  const launch = findServer(options, findRepo(projectDir), (command) => io.onPath(command));
  const server = await startThrowaway(launch, address, io);
  const owner = await createOwner(server.url, io);
  await announce(server, owner, io);
  return { url: server.url, token: owner.token, throwaway: true };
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

async function announce(server: Throwaway, owner: Owner, io: Io): Promise<void> {
  const page = await io.fetch(`${server.url}/`, { headers: { accept: 'text/html' } }).then(
    (res) => res.ok,
    () => false,
  );
  console.log(`\nthrowaway server ready at ${server.url}; it and its data go when kroma dev stops`);
  const open = page ? `open ${server.url}` : webClientHint(server);
  console.log(`  ${open}`);
  console.log(`  sign in as ${owner.username}, password ${owner.password}\n`);
}

function webClientHint(server: Throwaway): string {
  if (!server.repo) {
    return 'this server serves no web client';
  }
  const command = `KROMA_SERVER_URL=${server.url} bun run dev:web`;
  return `for the web client, run \`${command}\` and open http://localhost:${WEB_DEV_PORT}`;
}
