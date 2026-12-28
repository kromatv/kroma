import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import {
  FIRST_DESIGN,
  iconSvg,
  readIcon,
  searchIconify,
  searchTabler,
  TablerIcons,
} from '@kromatv/icon-studio';
import { drawIcon } from '../icon/draw-icon';
import { iconPath, readIconFile, writeIconFile } from '../icon/icon-file';
import { asksForSomething, type IconRequest } from '../icon/icon-request';
import { openStudio } from '../icon/open-studio';
import { studioFiles } from '../icon/studio-files';
import { openBrowser } from '../open-browser';
import { openProject, type Project, workingDir } from '../project';
import { style } from '../style';
import { untilSignal } from '../until-signal';

const MOST_LISTED = 40;

const tablerIcons = async () => TablerIcons.parse(JSON.parse(await studioFiles().tabler()));

/** What one `kroma icon` was asked for. With `search` it lists the icons those
 *  words find and draws nothing. `open` shows the studio in the browser. */
export interface IconOptions {
  dir?: string;
  cwd?: string;
  search?: string;
  request: IconRequest;
  open: boolean;
}

async function listIcons(query: string): Promise<number> {
  const tabler = searchTabler(await tablerIcons(), query);
  const others = await searchIconify(query, fetch).catch(() => []);
  const names = [...tabler, ...others.filter((name) => !name.startsWith('tabler:'))];
  names.slice(0, MOST_LISTED).forEach((name) => console.log(name));
  if (names.length > MOST_LISTED) {
    console.log(
      style.dim(`and ${names.length - MOST_LISTED} more: add a word, or open the studio`),
    );
  }
  return names.length > 0 ? 0 : 1;
}

async function draw({ dir, manifest }: Project, request: IconRequest, cwd: string): Promise<void> {
  const design = await drawIcon(readIcon(readIconFile(dir) ?? '') ?? FIRST_DESIGN, request, {
    tabler: tablerIcons,
    fetcher: fetch,
    drawing: (path) => readFileSync(resolve(cwd, path), 'utf8'),
  });
  writeIconFile(dir, iconSvg(design, manifest.name));
  console.log(`${style.green('drawn')} ${relative(cwd, iconPath(dir))}`);
}

async function edit(project: Project, show: (url: string) => void): Promise<void> {
  const studio = openStudio(project, null);
  console.log(`${style.bold(project.manifest.id)} icon studio at ${style.cyan(studio.url)}`);
  console.log(`  ${style.dim('each change is saved to')} ${iconPath(project.dir)}`);
  show(studio.url);
  await untilSignal();
  await studio.close();
}

/** `kroma icon`: opens the studio on the module's `icon.svg`, or, asked for
 *  something in particular, changes the icon and exits. */
export async function iconCommand(options: IconOptions): Promise<number> {
  if (options.search !== undefined) {
    return listIcons(options.search);
  }
  const cwd = workingDir(options);
  const project = openProject(options.dir ? resolve(cwd, options.dir) : cwd);
  if (asksForSomething(options.request)) {
    await draw(project, options.request, cwd);
    return 0;
  }
  await edit(project, options.open ? openBrowser : () => undefined);
  return 0;
}
