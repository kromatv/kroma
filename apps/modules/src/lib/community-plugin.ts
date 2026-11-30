import { readFileSync } from 'node:fs';
import type { FetchJson } from '@kromatv/registry';
import type { Plugin } from 'vite';
import { CommunityList, loadCommunity } from './community.ts';

const ID = 'virtual:kroma-community';
const RESOLVED = `\0${ID}`;
const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 15_000;

/** A registry document fetched for the build: https only, bounded in time and size. */
export const fetchDocument: FetchJson = async (url) => {
  const res = await fetch(url, {
    headers: { 'user-agent': 'kroma-modules-site' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`${url}: HTTP ${res.status}`);
  }
  if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) {
    throw new Error(`${url}: larger than ${MAX_BYTES} bytes`);
  }
  const text = await res.text();
  if (text.length > MAX_BYTES) {
    throw new Error(`${url}: larger than ${MAX_BYTES} bytes`);
  }
  return JSON.parse(text);
};

async function render(
  listPath: string,
  fetchJson: FetchJson,
  warn: (message: string) => void,
): Promise<string> {
  const list = CommunityList.parse(JSON.parse(readFileSync(listPath, 'utf8')));
  const { registries, skipped } = await loadCommunity(list, fetchJson);
  for (const reason of skipped) {
    warn(`community registries: skipped ${reason}`);
  }
  return `export default ${JSON.stringify(registries)};`;
}

/**
 * Serves `virtual:kroma-community`: the registries `listPath` lists, each one
 * fetched once per build and kept only when its documents parse.
 */
export function communityRegistries(listPath: string, fetchJson = fetchDocument): Plugin {
  let rendered: Promise<string> | undefined;
  return {
    name: 'kroma:community-registries',
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) {
        return undefined;
      }
      rendered ??= render(listPath, fetchJson, (message) => this.warn(message));
      return rendered;
    },
  };
}
