import { writeFile } from 'node:fs/promises';
import { fetchCatalog } from '../src/lib/catalog';

const catalog = await fetchCatalog({ GITHUB_TOKEN: process.env.GITHUB_TOKEN });
const entries = catalog.entries.filter((entry) => entry.channel === 'stable');
if (entries.length === 0) {
  throw new Error(`${catalog.repo} has no stable package to carry`);
}

await writeFile(
  new URL('../public/catalog-at-deploy.json', import.meta.url),
  JSON.stringify({ ...catalog, entries }),
);
