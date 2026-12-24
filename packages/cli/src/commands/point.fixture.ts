import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MODULE_SCHEMA_VERSION } from '@kromatv/registry';

/** A contract of `definer` with one point, `client`, at `revision`, and
 *  `extra` methods besides its required `add`. */
export function contractOf(definer: string, revision = 1, extra: Record<string, unknown> = {}) {
  return {
    definer,
    points: {
      client: {
        version: 1,
        revision,
        answers: 'named',
        methods: { add: { ask: 'Ref', answer: 'string' }, ...extra },
      },
    },
    types: { Ref: { fields: { client_ref: 'string' } } },
  };
}

/** A repository root holding `modules/`, the way `repoRoot` recognises one. */
export function repository(): string {
  const root = mkdtempSync(join(tmpdir(), 'kroma-points-'));
  mkdirSync(join(root, 'server'), { recursive: true });
  writeFileSync(join(root, 'server', 'Cargo.toml'), '[workspace]\n');
  mkdirSync(join(root, 'modules'));
  return root;
}

/** Writes a module under `root/modules/<id>` with `manifest` merged in, and
 *  each contract under its `points/`. */
export function moduleIn(
  root: string,
  manifest: { id: string } & Record<string, unknown>,
  contracts: Record<string, unknown> = {},
): string {
  const dir = join(root, 'modules', manifest.id);
  mkdirSync(join(dir, 'points'), { recursive: true });
  const full = {
    schemaVersion: MODULE_SCHEMA_VERSION,
    name: manifest.id,
    version: '0.1.0',
    ...manifest,
  };
  writeFileSync(join(dir, 'module.json'), JSON.stringify(full));
  for (const [definer, contract] of Object.entries(contracts)) {
    writeFileSync(join(dir, 'points', `${definer}.json`), `${JSON.stringify(contract, null, 2)}\n`);
  }
  return dir;
}
