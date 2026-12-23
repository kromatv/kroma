import { relative, resolve } from 'node:path';
import { targetDir } from '../cargo';
import { builtPages } from '../fe/pages';
import { openProject, type Project } from '../project';
import { style } from '../style';
import { type DevServer, type DevServerOptions, serverForDev } from '../throwaway/server-for-dev';
import { untilSignal } from '../until-signal';
import { feOutDir } from './build';
import { HotUi } from './dev-hot';
import { Loop } from './dev-loop';
import { type Part, watchProject } from './dev-watch';

export interface DevOptions extends DevServerOptions {
  dir?: string;
  cwd?: string;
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

/** Prints where to look at the module once it is installed: its pages with a
 *  link in the app, else its own page in the admin. */
async function sayWhereToLook(project: Project, web: string): Promise<void> {
  const pages = await builtPages(feOutDir(project));
  const paths = pages.length > 0 ? pages : [`/admin/modules/${project.manifest.id}`];
  for (const path of paths) {
    console.log(`  ${style.green('open')} ${web}${path}`);
  }
}

/** `kroma dev`: build the module once and install it on the server, then
 *  rebuild and reinstall the half that changed on every save. Upload rather
 *  than copy, so the server can be this machine or the NAS. The frontend is
 *  also served live, and a save under `ui/` reaches the page with no install
 *  on a server that loads it from there. */
export async function devCommand(options: DevOptions): Promise<number> {
  const cwd = options.cwd ?? process.cwd();
  const project = openProject(options.dir ? resolve(cwd, options.dir) : cwd);
  const server = await serverForDev(options, project);
  const { web } = server;
  const loop = new Loop({
    project,
    server,
    targetDir: targetDir(cwd, [project]),
    onInstalled: () => (web ? sayWhereToLook(project, web) : Promise.resolve()),
  });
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
