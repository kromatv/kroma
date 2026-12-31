import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const REPORTS = join(homedir(), 'Library', 'Logs', 'DiagnosticReports');

/** The files this Mac wrote on the crashes of the program whose name starts with `program`. */
export function crashReports(program: string): string[] {
  const reports = existsSync(REPORTS) ? readdirSync(REPORTS) : [];
  return reports.filter((name) => name.startsWith(program)).map((name) => join(REPORTS, name));
}
