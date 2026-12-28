import { buildComponent, targetDir } from '../cargo';
import { exec } from '../exec';
import { HOST_PROFILE, hostCrate, hostTarget } from '../host-crate';
import { findProjects, type Project, workingDir } from '../project';
import { repoRoot } from '../scaffold/versions';
import { style } from '../style';

export interface AuditOptions {
  dirs: readonly string[];
  /** One JSON document per module instead of the report a person reads. */
  json?: boolean;
  cwd?: string;
}

/** Where the crate that runs an audit is, and where cargo builds it. */
export interface AuditHost {
  manifest: string;
  /** Empty inside the repository, whose own `dev` profile optimises the host. */
  profile: readonly string[];
  /** Empty inside the repository, where the server workspace's own target is used. */
  env: { CARGO_TARGET_DIR?: string };
}

/**
 * The host an audit runs a module on: the repository's own crate, else the one
 * the SDK carries beside this CLI, built into the module's own target directory
 * so it survives a reinstall of `node_modules`.
 */
export function auditHost(cwd: string, moduleTarget: string): AuditHost {
  const manifest = hostCrate('kroma-module-audit', cwd);
  return repoRoot(cwd)
    ? { manifest, profile: [], env: {} }
    : { manifest, profile: HOST_PROFILE, env: { CARGO_TARGET_DIR: hostTarget(moduleTarget) } };
}

async function passes(
  project: Project,
  dir: string,
  host: AuditHost,
  options: AuditOptions,
  cwd: string,
): Promise<boolean> {
  const component = await buildComponent(project, dir, 'dev');
  if (!component) {
    if (!options.json) {
      console.log(`${style.bold(project.manifest.id)}: no component, nothing to audit`);
    }
    return true;
  }
  const args = ['run', '--quiet', ...host.profile, '--manifest-path', host.manifest];
  args.push('--bin', 'kroma-audit', '--', project.dir, component);
  if (options.json) {
    args.push('--json');
  } else {
    console.log('');
  }
  const ran = await exec('cargo', args, { cwd, env: { ...process.env, ...host.env } });
  return ran.exitCode === 0;
}

/**
 * `kroma audit`: builds each module's component, starts it alone behind a
 * network that records every connection and lets none out, drives it, and prints
 * what it attempted beside what its manifest declares. Exits 1 when any module
 * attempted something it does not declare, or could not be audited.
 */
export async function auditCommand(options: AuditOptions): Promise<number> {
  const cwd = workingDir(options);
  const projects = findProjects(options.dirs, cwd);
  const dir = targetDir(cwd, projects);
  const host = auditHost(cwd, dir);

  const failed: string[] = [];
  for (const project of projects) {
    if (!(await passes(project, dir, host, options, cwd))) {
      failed.push(project.manifest.id);
    }
  }
  if (failed.length > 0 && !options.json) {
    console.log(`\n${failed.length} module(s) did not pass: ${failed.join(', ')}`);
  }
  return failed.length > 0 ? 1 : 0;
}
