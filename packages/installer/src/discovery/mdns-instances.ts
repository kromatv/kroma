import type { DnsRecord } from './dns';

export const DOMAIN = 'local';

/** One service a device on this network says it offers. */
export interface MdnsService {
  host: string;
  type: string;
  instance: string;
  port: number;
}

interface Announced {
  host: string;
  type: string;
}

/**
 * Pairs each instance the network announces with the port it names, which come
 * in one response or in two, in either order. `onService` hears an instance the
 * first time its port is known, and again each time that port changes.
 */
export class MdnsInstances {
  private readonly found = new Map<string, MdnsService>();
  private readonly ports = new Map<string, number>();
  private readonly pending = new Map<string, Announced>();

  constructor(
    private readonly types: readonly string[],
    private readonly onService?: (service: MdnsService) => void,
  ) {}

  /** Takes in what `host` answered, and returns the instances it left without a port. */
  hear(records: readonly DnsRecord[], host: string): string[] {
    const announced: string[] = [];
    for (const record of records) {
      if (record.kind === 'srv') {
        this.ports.set(record.name, record.port);
      } else if (record.kind === 'ptr' && this.announce(record.target, host)) {
        announced.push(record.target);
      }
    }

    for (const [name, waiting] of this.pending) {
      this.settle(name, waiting);
    }
    return announced.filter((name) => this.pending.has(name));
  }

  services(): MdnsService[] {
    return [...this.found.values()];
  }

  private announce(name: string, host: string): boolean {
    const lower = name.toLowerCase();
    const type = this.types.find((one) => lower.endsWith(suffixOf(one).toLowerCase()));
    if (!type) {
      return false;
    }
    this.pending.set(name, { host, type });
    return true;
  }

  private settle(name: string, { host, type }: Announced): void {
    const port = this.ports.get(name);
    if (port === undefined) {
      return;
    }
    this.pending.delete(name);
    const key = `${host}|${name.toLowerCase()}`;
    const changed = this.found.get(key)?.port !== port;
    const service = { host, type, instance: name.slice(0, -suffixOf(type).length), port };
    this.found.set(key, service);
    if (changed) {
      this.onService?.(service);
    }
  }
}

function suffixOf(type: string): string {
  return `.${type}.${DOMAIN}`;
}
