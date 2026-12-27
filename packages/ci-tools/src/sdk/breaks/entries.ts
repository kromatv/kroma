import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

const Preset = z
  .object({
    compilerOptions: z.object({ paths: z.record(z.string(), z.array(z.string())) }).loose(),
  })
  .loose();

export type Preset = z.infer<typeof Preset>;

const SHARED = 'types/module-sdk/src/shared.d.ts';
const DOMAINS = 'types/client/src/api';

/** The tsconfig preset of an unpacked SDK. */
export function presetOf(sdk: string): Preset {
  return Preset.parse(JSON.parse(readFileSync(join(sdk, 'tsconfig.module.json'), 'utf8')));
}

function shared(sdk: string): string[] {
  const list = /SHARED_MODULES: readonly \[[^\]]*\]/.exec(readFileSync(join(sdk, SHARED), 'utf8'));
  return [...(list?.[0] ?? '').matchAll(/['"](@kromatv\/[^'"]+)['"]/g)].map(
    ([, name = '']) => name,
  );
}

/** What a page may import of KROMA's from an unpacked SDK: each specifier, and
 *  the declaration file it resolves to there. */
export function entriesOf(sdk: string): Map<string, string> {
  const { paths } = presetOf(sdk).compilerOptions;
  const named = shared(sdk).map((name): [string, string] => [name, paths[name]?.[0] ?? '']);
  const domains = readdirSync(join(sdk, DOMAINS)).map((domain): [string, string] => [
    `@kromatv/client/${domain}`,
    join(DOMAINS, domain, 'index.d.ts'),
  ]);
  return new Map(
    [...named, ...domains]
      .map(([name, file]): [string, string] => [name, join(sdk, file)])
      .filter(([, file]) => file.endsWith('.d.ts') && existsSync(file)),
  );
}
