import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { vi } from 'vitest';

const os = await vi.importActual<typeof import('node:os')>('node:os');
const home = mkdtempSync(join(os.tmpdir(), 'kroma-home-'));

/** What `vi.mock('node:os', ...)` answers, so a test keeps its files in a home of its own. */
export const { hostname, networkInterfaces, tmpdir } = os;
export const homedir = () => home;
