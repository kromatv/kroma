import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { byCodeUnit } from '../sort';

/**
 * Names every domain of the client in its staged entry. A domain adds itself
 * to `KromaClient` from a file only a bundler's glob finds, so a module built
 * against the declarations alone would otherwise see `client.library` as
 * nothing.
 */
export function declareDomains(_from: string, typesDir: string): void {
  const src = join(typesDir, 'src');
  const domains = readdirSync(join(src, 'api'))
    .filter((name) => existsSync(join(src, 'api', name, 'client.d.ts')))
    .sort(byCodeUnit);
  if (domains.length === 0) {
    throw new Error(`${src}/api holds no client.d.ts: the client's domains moved`);
  }
  const entry = join(src, 'index.d.ts');
  const imports = domains.map((name) => `import './api/${name}/client';\n`).join('');
  writeFileSync(entry, `${imports}${readFileSync(entry, 'utf8')}`);
}
