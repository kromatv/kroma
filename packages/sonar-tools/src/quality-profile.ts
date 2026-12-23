import { z } from 'zod';

const API = 'https://sonarcloud.io/api';
const ORGANIZATION = 'kromatv';
const PROJECT = 'kromatv_kroma';
const MAX_BODY = 5_000_000;

/** The parameters a profile sets on one rule. */
export type Params = Record<string, string>;

const Profiles = z.object({
  profiles: z.array(z.object({ name: z.string(), language: z.string() })),
});

const ExportedRule = z.object({
  repository: z.string(),
  key: z.string().regex(/^S\d+$/),
  params: z.record(z.string(), z.string()),
});

async function fetchText(path: string): Promise<string> {
  const response = await fetch(`${API}${path}`);
  if (!response.ok) {
    throw new Error(`${path}: HTTP ${response.status}`);
  }
  const text = await response.text();
  if (text.length > MAX_BODY) {
    throw new Error(`${path}: response over ${MAX_BODY} bytes`);
  }
  return text;
}

const tag = (block: string, name: string) =>
  new RegExp(`<${name}>([^<]*)</${name}>`).exec(block)?.[1] ?? '';

function exportedRules(xml: string): z.infer<typeof ExportedRule>[] {
  return [...xml.matchAll(/<rule>([\s\S]*?)<\/rule>/g)].map(([, block = '']) =>
    ExportedRule.parse({
      repository: tag(block, 'repositoryKey'),
      key: tag(block, 'key'),
      params: Object.fromEntries(
        [...block.matchAll(/<parameter>([\s\S]*?)<\/parameter>/g)].map(([, param = '']) => [
          tag(param, 'key'),
          tag(param, 'value'),
        ]),
      ),
    }),
  );
}

/** The rules the project's TypeScript profile has on, by key, with their parameters. */
export async function activeRules(): Promise<Map<string, Params>> {
  const { profiles } = Profiles.parse(
    JSON.parse(
      await fetchText(`/qualityprofiles/search?organization=${ORGANIZATION}&project=${PROJECT}`),
    ),
  );
  const profile = profiles.find((one) => one.language === 'ts');
  if (!profile) {
    throw new Error('the project has no TypeScript quality profile');
  }
  const xml = await fetchText(
    `/qualityprofiles/export?organization=${ORGANIZATION}&language=ts&qualityProfile=${encodeURIComponent(profile.name)}`,
  );
  return new Map(
    exportedRules(xml)
      .filter((rule) => rule.repository === 'typescript')
      .map((rule) => [rule.key, rule.params]),
  );
}
