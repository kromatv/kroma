import { $ } from 'bun';
import { warning } from '../github/actions';

const TAURI_DEPS = [
  'libwebkit2gtk-4.1-dev',
  'libgtk-3-dev',
  'librsvg2-dev',
  'libayatana-appindicator3-dev',
  'patchelf',
  'file',
];

async function present(binary: string): Promise<boolean> {
  return (await $`command -v ${binary}`.quiet().nothrow()).exitCode === 0;
}

const LIMIT_EXCEEDED = new Set([124, 137]);

async function fetched(packages: readonly string[]): Promise<boolean> {
  const update = await $`sudo timeout --kill-after=5 40 apt-get update`.nothrow();
  if (LIMIT_EXCEEDED.has(update.exitCode)) {
    return false;
  }
  const download =
    await $`sudo timeout --kill-after=5 90 apt-get install -y --download-only --no-install-recommends -o Acquire::Retries=3 ${packages}`.nothrow();
  return download.exitCode === 0;
}

const leaveTheNearestMirror = () => $`sudo sed -i /azure/d /etc/apt/apt-mirrors.txt`.nothrow();

/** Installs `packages`, from the mirror inside Azure first and from Ubuntu's own once that one is
 *  too slow. Only the download is timed: a package half set up would break the next attempt. */
export async function apt(packages: readonly string[], attempts = 4): Promise<void> {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    if (await fetched(packages)) {
      await $`sudo apt-get install -y --no-install-recommends ${packages}`;
      return;
    }
    warning(`apt attempt ${attempt} for ${packages.join(' ')} stalled or failed`);
    await leaveTheNearestMirror();
  }
  throw new Error(`could not install ${packages.join(' ')} after ${attempts} attempts`);
}

async function ffmpeg(): Promise<void> {
  if (await present('ffmpeg')) {
    const [banner] = (await $`ffmpeg -version`.text()).split('\n');
    console.log(`already on the image: ${banner}`);
    return;
  }
  await apt(['ffmpeg']);
}

const tauriDeps = () => apt(TAURI_DEPS);

export async function main(argv: string[]): Promise<void> {
  const [tool] = argv;
  if (tool === 'ffmpeg') {
    return ffmpeg();
  }
  if (tool === 'tauri-deps') {
    return tauriDeps();
  }
  throw new Error('usage: bun run ci tools <ffmpeg|tauri-deps>');
}
