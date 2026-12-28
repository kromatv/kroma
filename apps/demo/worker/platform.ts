/** The parts of Cloudflare's runtime this Worker calls, as their documentation describes them. */
export interface ContainerPort {
  fetch(request: Request | string, init?: RequestInit): Promise<Response>;
}

interface ContainerProcess {
  output(): Promise<{ stdout: ArrayBuffer; exitCode: number }>;
}

export interface CopyContainer {
  readonly running: boolean;
  readonly images: { server: string };
  start(options: {
    image: string;
    instance: { vcpu: number; memoryMib: number; diskMb: number };
    enableInternet: boolean;
    env: Record<string, string>;
  }): void;
  getTcpPort(port: number): ContainerPort;
  exec(command: string[]): Promise<ContainerProcess>;
  interceptOutboundHttp(host: string, handler: Fetcher): Promise<void>;
  interceptOutboundHttps(host: string, handler: Fetcher): Promise<void>;
  setInactivityTimeout(milliseconds: number): Promise<void>;
  destroy(): Promise<void>;
}

interface ObjectStorage {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
  setAlarm(time: number): Promise<void>;
  deleteAll(): Promise<void>;
}

export interface ObjectState {
  readonly id: { toString(): string };
  readonly storage: ObjectStorage;
  readonly container?: CopyContainer;
  readonly exports: { Catalogue: Fetcher };
  blockConcurrencyWhile(work: () => Promise<void>): Promise<void>;
}

export interface ObjectNamespace<T> {
  getByName(name: string): T;
}

export interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

export interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}
