// Listening on DNS-SD needs a native resolver, so a native shell registers one; a browser has none
// and sweeps the network instead. The answer has a host and a port and never says http or https:
// `resolveServerOrigin` asks.

export interface AnnouncedServer {
  name?: string;
  host: string;
  port: number;
}

export type ServerBrowse = (timeoutMs: number) => Promise<AnnouncedServer[]>;
