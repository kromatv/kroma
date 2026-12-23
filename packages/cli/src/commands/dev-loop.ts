import { join } from 'node:path';
import { writeApiClient } from '../api/api-client';
import { packForDev } from '../bundle/pack';
import { buildComponent } from '../cargo';
import { buildFrontend } from '../fe/build';
import type { Project } from '../project';
import { uploadBundle } from '../server';
import { writeSlotTypes } from '../slot-types';
import { style } from '../style';
import type { DevServer } from '../throwaway/server-for-dev';
import { feOutDir } from './build';
import { DevMigrations } from './dev-migrations';
import type { Part } from './dev-watch';
import { writeMessageTypes } from './i18n';

/** What one `kroma dev` builds, and where it installs it. */
export interface LoopOptions {
  project: Project;
  server: DevServer;
  targetDir: string;
  /** Called once, after the first install that worked. */
  onInstalled: () => Promise<void>;
}

/** The builds of one `kroma dev`, one at a time: what is asked for while one
 *  runs waits, and is then built once. */
export class Loop {
  private binPath: string | null = null;
  private hasFe = false;
  private installed = false;
  private running: Promise<void> | null = null;
  private readonly pending = new Set<Part>();
  private readonly migrations: DevMigrations;

  constructor(private readonly options: LoopOptions) {
    this.migrations = new DevMigrations(options.project, options.server);
  }

  idle(): Promise<void> {
    return this.running ? this.running.then(() => this.idle()) : Promise.resolve();
  }

  request(parts: Iterable<Part>): void {
    for (const p of parts) {
      this.pending.add(p);
    }
    if (this.running) {
      return;
    }
    this.running = this.drain().finally(() => {
      this.running = null;
      if (this.pending.size > 0) {
        this.request([]);
      }
    });
  }

  private async drain(): Promise<void> {
    const parts = new Set(this.pending);
    this.pending.clear();
    const started = Date.now();
    try {
      await this.build(parts);
      const file = await this.install();
      console.log(`  ${style.green('installed')} ${file} in ${Date.now() - started}ms`);
      await this.report();
    } catch (error) {
      console.error(
        `  ${style.red('failed')}: ${error instanceof Error ? error.message : String(error)}`,
      );
      console.error('  the running module is left as it was');
    }
  }

  private async build(parts: ReadonlySet<Part>): Promise<void> {
    const both = parts.has('points');
    const clientMoved = (both || parts.has('server')) && (await this.buildServer());
    if (both || clientMoved || parts.has('ui')) {
      await this.buildUi();
    }
  }

  private async buildServer(): Promise<boolean> {
    const { project, targetDir } = this.options;
    this.migrations.verify();
    this.binPath = await buildComponent(project, targetDir, 'dev-kmod');
    return (await writeApiClient(project, targetDir)) !== null;
  }

  private async buildUi(): Promise<void> {
    const { project } = this.options;
    writeMessageTypes([project]);
    writeSlotTypes(project);
    this.hasFe = await buildFrontend(project, feOutDir(project), 'development');
  }

  private async install(): Promise<string> {
    const { project, server } = this.options;
    const packed = packForDev({
      project,
      binPath: this.binPath,
      feDir: this.hasFe ? feOutDir(project) : null,
      outDir: join(project.dir, 'dist', 'dev'),
    });
    await uploadBundle(server, packed.path, 'dev');
    return packed.file;
  }

  private async report(): Promise<void> {
    for (const line of this.migrations.installed()) {
      console.log(`  ${style.yellow('migrations')} ${line}`);
    }
    if (!this.installed) {
      this.installed = true;
      await this.options.onInstalled();
    }
  }
}
