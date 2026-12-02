import { existsSync, watch } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { packForDev } from '../bundle/pack';
import { writeApiClient } from '../api/api-client';
import { buildComponent, targetDir } from '../cargo';
import { buildFrontend } from '../fe/build';
import { openProject, type Project } from '../project';
import { type Server, uploadBundle } from '../server';
import { writeSlotTypes } from '../slot-types';
import { style } from '../style';
import { type DevServer, type DevServerOptions, serverForDev } from '../throwaway/server-for-dev';
import { untilSignal } from '../until-signal';
import { feOutDir } from './build';
import { HotUi } from './dev-hot';
import { writeMessageTypes } from './i18n';

export interface DevOptions extends DevServerOptions {
  dir?: string;
  cwd?: string;
}

const DEBOUNCE_MS = 120;

type Part = 'server' | 'ui' | 'bundle';

export function partOf(project: Project, file: string): Part | null {
  const rel = relative(project.dir, file);
  if (rel.startsWith('..') || rel.startsWith('dist') || rel.startsWith('.bundle')) {
    return null;
  }
  if (rel.startsWith('server/')) {
    return rel.endsWith('.rs') || rel.endsWith('Cargo.toml') ? 'server' : null;
  }
  if (rel.startsWith('ui/')) {
    return rel.includes('/dist/') || rel.includes('node_modules') ? null : 'ui';
  }
  if (rel.startsWith('locales/') || rel === 'module.json') {
    return 'ui';
  }
  if (rel.startsWith('icon.')) {
    return 'bundle';
  }
  return null;
}

class Loop {
  private binPath: string | null = null;
  private hasFe = false;
  private running: Promise<void> | null = null;
  private readonly pending = new Set<Part>();

  constructor(
    private readonly project: Project,
    private readonly server: Server,
    private readonly dir: string,
  ) {}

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
      if (parts.has('server')) {
        this.binPath = await buildComponent(this.project, this.dir, 'dev-kmod');
        await writeApiClient(this.project, this.dir);
      }
      if (parts.has('ui')) {
        writeMessageTypes([this.project]);
        writeSlotTypes(this.project);
        this.hasFe = await buildFrontend(this.project, feOutDir(this.project), 'development');
      }
      const packed = packForDev({
        project: this.project,
        binPath: this.binPath,
        feDir: this.hasFe ? feOutDir(this.project) : null,
        outDir: join(this.project.dir, 'dist', 'dev'),
      });
      await uploadBundle(this.server, packed.path, 'dev');
      console.log(`  ${style.green('installed')} ${packed.file} in ${Date.now() - started}ms`);
    } catch (e) {
      console.error(`  ${style.red('failed')}: ${e instanceof Error ? e.message : String(e)}`);
      console.error('  the running module is left as it was');
    }
  }
}

const WATCHED = [
  'server/src',
  'server/Cargo.toml',
  'ui/src',
  'locales',
  'module.json',
  'icon.svg',
  'icon.png',
];

/** Watches the module's sources and calls `onSave` once per part after a
 *  burst of saves settles. Resolves the folders it watches; `signal` stops it. */
export function watchProject(
  project: Project,
  onSave: (part: Part, file: string) => void,
  signal?: AbortSignal,
): string[] {
  const timers = new Map<Part, ReturnType<typeof setTimeout>>();
  const roots = WATCHED.map((r) => join(project.dir, r)).filter((r) => existsSync(r));
  for (const root of roots) {
    watch(root, { recursive: true, signal }, (_event, name) => {
      const file = join(root, name ?? '');
      const part = partOf(project, file);
      if (!part) {
        return;
      }
      clearTimeout(timers.get(part));
      timers.set(
        part,
        setTimeout(() => onSave(part, file), DEBOUNCE_MS),
      );
    });
  }
  return roots;
}

/** The part of the dev loop `finishDev` drives. */
export interface Finishing {
  request(parts: Iterable<Part>): void;
  idle(): Promise<void>;
}

/** Stops the live UI, installs the UI as it stands when the page was shown
 *  saves the installed copy lacks, and waits for the builds to finish. A
 *  throwaway server is on its way out, so it gets no install. */
export async function finishDev(
  loop: Finishing,
  hot: Pick<HotUi, 'stop'> | null,
  server: Pick<DevServer, 'throwaway'>,
): Promise<void> {
  const unsaved = await hot?.stop();
  if (unsaved && !server.throwaway) {
    console.log('\ninstalling the UI as it stands now');
    loop.request(['ui']);
  }
  await loop.idle();
}

/** `kroma dev`: build the module once and install it on the server, then
 *  rebuild and reinstall the half that changed on every save. Upload rather
 *  than copy, so the server can be this machine or the NAS. The frontend is
 *  also served live, and a save under `ui/` reaches the page with no install
 *  on a server that loads it from there. */
export async function devCommand(options: DevOptions): Promise<number> {
  const cwd = options.cwd ?? process.cwd();
  const project = openProject(options.dir ? resolve(cwd, options.dir) : cwd);
  const server = await serverForDev(options, project.dir);
  const dir = targetDir(cwd, [project]);
  const loop = new Loop(project, server, dir);
  const hot = await HotUi.start(project, server);
  console.log(`${style.bold(project.manifest.id)} -> ${server.url}`);
  loop.request(['server', 'ui']);

  const roots = watchProject(project, (part, file) => {
    if (hot?.takes(file)) {
      return;
    }
    console.log(`\n${relative(project.dir, file)} changed`);
    loop.request([part]);
  });
  console.log(`watching ${roots.map((r) => relative(project.dir, r)).join(', ')}\n`);
  await loop.idle();
  await hot?.keep();
  await untilSignal();
  await finishDev(loop, hot, server);
  return 0;
}
