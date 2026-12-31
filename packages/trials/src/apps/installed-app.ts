import type { TrialApp, Versions } from './app';

/** An app put on a device from its package, and updated by putting another one over it. */
export abstract class InstalledApp implements TrialApp {
  abstract readonly name: string;
  readonly update?: (goAround: () => Promise<void>) => Promise<void>;

  constructor(private readonly versions: Versions) {
    const { released } = versions;
    if (released !== undefined) {
      this.update = (goAround) => this.updateFrom(released, goAround);
    }
  }

  open(): Promise<void> {
    return this.openNew(this.versions.now);
  }

  abstract reopen(): Promise<void>;
  abstract picture(file: string): Promise<void>;
  abstract trouble(): Promise<string[]>;
  abstract close(): Promise<void>;

  /** Puts `version` on a device that never had the app, and starts it. */
  protected abstract openNew(version: string): Promise<void>;

  /** Puts `version` over the one there, which keeps what it holds, and starts it. */
  protected abstract openOver(version: string): Promise<void>;

  private async updateFrom(older: string, goAround: () => Promise<void>): Promise<void> {
    await this.openNew(older);
    await goAround();
    await this.openOver(this.versions.now);
  }
}
