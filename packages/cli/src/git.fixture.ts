import { exec } from './exec';

const SETTINGS = ['user.name=T', 'user.email=t@example.com', 'commit.gpgsign=false'];

/** Runs git in `cwd` as an author of its own, whatever the machine is set to. */
export function git(cwd: string, ...args: string[]) {
  const settings = SETTINGS.flatMap((setting) => ['-c', setting]);
  return exec('git', [...settings, ...args], { cwd, quiet: true });
}
