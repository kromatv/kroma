import { spawn } from 'node:child_process';

/** The program and arguments that open `url` in the default browser on
 *  `platform`. */
export function browserCommand(url: string, platform: NodeJS.Platform): [string, string[]] {
  if (platform === 'darwin') {
    return ['open', [url]];
  }
  if (platform === 'win32') {
    return ['rundll32', ['url.dll,FileProtocolHandler', url]];
  }
  return ['xdg-open', [url]];
}

/** Opens `url` in the default browser, and stays silent when that fails: the
 *  link is printed anyway. */
export function openBrowser(url: string): void {
  const [command, args] = browserCommand(url, process.platform);
  const child = spawn(command, args, { stdio: 'ignore', detached: true });
  child.on('error', () => undefined);
  child.unref();
}
