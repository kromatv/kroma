import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Gives the run a temporary folder of its own, so no test has to remove what it wrote there. */
export default function ownTemporaryFolder() {
  const folder = mkdtempSync(join(tmpdir(), 'kroma-tests-'));
  Object.assign(process.env, { TMPDIR: folder });
  return () => rmSync(folder, { recursive: true, force: true });
}
