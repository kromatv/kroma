import sonarjs from 'eslint-plugin-sonarjs';
import { z } from 'zod';
import type { Params } from './quality-profile';

const RULES = sonarjs.rules ?? {};

const OPTIONS: Record<string, (params: Params) => unknown[]> = {
  'class-name': (p) => [{ format: p.format }],
  'cognitive-complexity': (p) => [Number(p.threshold)],
  'content-length': (p) => [
    {
      fileUploadSizeLimit: Number(p.fileUploadSizeLimit),
      standardSizeLimit: Number(p.standardSizeLimit),
    },
  ],
  'max-switch-cases': (p) => [Number(p.maximum)],
  'no-hardcoded-passwords': (p) => [{ passwordWords: (p.passwordWords ?? '').split(',') }],
  'no-hardcoded-secrets': (p) => [
    { secretWords: p.secretWords, randomnessSensibility: Number(p.randomnessSensibility) },
  ],
  'no-nested-functions': (p) => [{ threshold: Number(p.max) }],
};

const RuleDocs = z.object({
  url: z.string().optional(),
  requiresTypeChecking: z.boolean().optional(),
});

function sonarKey(url: string | undefined): string | null {
  const found = /RSPEC-?(\d+)|\/S(\d+)/i.exec(url ?? '');
  return found ? `S${found[1] ?? found[2]}` : null;
}

function severity(name: string, key: string, params: Params): unknown {
  const options = OPTIONS[name];
  if (options) {
    return ['error', ...options(params)];
  }
  if (Object.keys(params).length > 0) {
    throw new Error(
      `sonarjs/${name} (${key}) takes ${Object.keys(params).join(',')}: map them in OPTIONS`,
    );
  }
  return 'error';
}

/** One Sonar rule its own plugin runs in oxlint. */
export interface NativeRule {
  key: string;
  rule: string;
  severity: unknown;
}

/** Each rule of `active` the plugin has and that needs no types, at the severity oxlint takes. */
export function nativeRules(active: ReadonlyMap<string, Params>): NativeRule[] {
  return Object.entries(RULES).flatMap(([name, rule]) => {
    const docs = RuleDocs.parse(rule.meta?.docs ?? {});
    const key = sonarKey(docs.url);
    const params = key && !docs.requiresTypeChecking ? active.get(key) : undefined;
    return key && params
      ? [{ key, rule: `sonarjs/${name}`, severity: severity(name, key, params) }]
      : [];
  });
}
