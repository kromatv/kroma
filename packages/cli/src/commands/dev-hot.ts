import { relative } from 'node:path';
import { dropDevEntry, registerDevEntry } from '../dev-entry';
import { serveUi, type UiServer } from '../fe/dev-server';
import type { Project } from '../project';
import type { Server } from '../server';
import { style } from '../style';

const HEARTBEAT_MS = 10_000;

/** The module's `ui/` served live to the browser while the server takes it:
 *  a save there reaches the page through Vite, and the dev loop leaves it
 *  alone. Until the server takes it, and on a server that never will, every
 *  save rebuilds and installs as before. */
export class HotUi {
  private active = false;
  private told = false;
  private dirty = false;
  private timer: ReturnType<typeof setInterval> | undefined;

  private constructor(
    private readonly project: Project,
    private readonly server: Server,
    private readonly ui: UiServer,
  ) {}

  /** Starts the UI dev server, or resolves `null` for a module without a frontend. */
  static async start(project: Project, server: Server): Promise<HotUi | null> {
    const ui = await serveUi(project, server.url);
    return ui ? new HotUi(project, server, ui) : null;
  }

  /** Registers the entry with the server now, then every ten seconds. */
  async keep(): Promise<void> {
    await this.beat();
    this.timer = setInterval(() => void this.beat(), HEARTBEAT_MS);
  }

  /** Whether a save of `file` is the dev server's to deliver. */
  takes(file: string): boolean {
    if (!this.active || !relative(this.project.dir, file).startsWith('ui/')) {
      return false;
    }
    this.dirty = true;
    return true;
  }

  /** Hands the page back to the installed bundle and stops the dev server.
   *  Resolves whether saves were delivered that the installed copy lacks. */
  async stop(): Promise<boolean> {
    clearInterval(this.timer);
    if (this.active) {
      await dropDevEntry(this.server, this.project.manifest.id);
    }
    await this.ui.close();
    return this.dirty;
  }

  private async beat(): Promise<void> {
    const took = await registerDevEntry(this.server, this.project.manifest.id, this.ui.entry);
    if (took === this.active && this.told) {
      return;
    }
    if (took) {
      console.log(served(this.ui.entry));
    } else {
      console.log(this.told ? DROPPED : NOT_TAKEN);
    }
    this.active = took;
    this.told = true;
  }
}

const NOT_TAKEN = `  ${style.dim('ui')} the server does not load the UI from kroma dev: each save rebuilds and installs it`;
const DROPPED = `  ${style.yellow('ui')} the server stopped taking the live UI: each save rebuilds and installs it until it answers again`;

function served(entry: string): string {
  return `  ${style.green('ui')} served live from ${entry}: reload the page once, then a save shows without an install`;
}
