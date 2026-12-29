import { relative, resolve } from 'node:path';
import { targetDir } from '../cargo';
import { builtPages } from '../fe/pages';
import { moduleIcon } from '../icon/icon-subject';
import { openStudio, type Studio } from '../icon/open-studio';
import { openProject, type Project, workingDir } from '../project';
import { style } from '../style';
import { systemIo } from '../throwaway/io';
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

async function sayWhereToLook(project: Project, web: string): Promise<void> {
  const pages = await builtPages(feOutDir(project));
  const paths = pages.length > 0 ? pages : [`/admin/modules/${project.manifest.id}`];
  for (const path of paths) {
    console.log(`  ${style.green('open')} ${web}${path}`);
  }
}

function studioBeside(project: Project, server: DevServer): Studio {
  const studio = openStudio(moduleIcon(project), server.url);
  console.log(`  ${style.green('icon')} draw it at ${studio.url}, each change installs`);
  return studio;
}

/** `kroma dev`: build the module once and install it on the server, then
 *  rebuild and reinstall the half that changed on every save. Upload rather
 *  than copy, so the server can be this machine or the NAS. The frontend is
 *  also served live, and a save under `ui/` reaches the page with no install
 *  on a server that loads it from there. The icon studio runs beside it. */
export async function devCommand(options: DevOptions): Promise<number> {
  const cwd = workingDir(options);
  const project = openProject(options.dir ? resolve(cwd, options.dir) : cwd);
  const server = await serverForDev(options, project, systemIo);
  const { web } = server;
  const loop = new Loop({
    project,
    server,
    targetDir: targetDir(cwd, [project]),
    onInstalled: () => (web ? sayWhereToLook(project, web) : Promise.resolve()),
  });
  const hot = await HotUi.start(project, server);
  console.log(`${style.bold(project.manifest.id)} -> ${server.url}`);
  const studio = studioBeside(project, server);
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
  await studio.close();
  await finishDev(loop, hot, server);
  return 0;
}
