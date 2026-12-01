import { type KnownVersions, ModuleRecord, RegistryDescriptor } from '@kromatv/registry';
import { Catalog } from '../bundle/catalog';
import { documentText, registryDocuments } from '../commands/registry';
import type { GitHub, Pages } from './github';

const REPO = /^([^/]+)\/([^/]+)$/;

/** Where GitHub Pages serves a repository that has no custom domain. */
export function pagesUrl(repo: string): string {
  const match = REPO.exec(repo);
  if (!match?.[1] || !match[2]) {
    throw new Error(`${repo} is not owner/name`);
  }
  const host = `${match[1].toLowerCase()}.github.io`;
  return match[2].toLowerCase() === host ? `https://${host}` : `https://${host}/${match[2]}`;
}

/** Where the registry will be served, and whether Pages still has to be turned on. */
export interface PagesTarget {
  base: string;
  enable: boolean;
}

function builtFrom(pages: Pages): string {
  if (pages.build_type === 'workflow' || !pages.source) {
    return 'a workflow';
  }
  return `${pages.source.branch}${pages.source.path}`;
}

/** The Pages site the branch is served at. A site already built from another
 *  branch, another folder or a workflow is refused: the registry would not be served. */
export async function pagesTarget(gh: GitHub, branch: string): Promise<PagesTarget> {
  const pages = await gh.pages();
  if (!pages) {
    return { base: pagesUrl(gh.repo), enable: true };
  }
  const from = builtFrom(pages);
  if (from !== `${branch}/`) {
    throw new Error(
      `GitHub Pages on ${gh.repo} is built from ${from}, so a registry on ${branch} would not be served. Build Pages from ${branch} (/), or pass --branch.`,
    );
  }
  return { base: pages.html_url.replace(/\/$/, ''), enable: false };
}

async function readJson(gh: GitHub, branch: string, path: string): Promise<unknown> {
  const text = await gh.readFile(branch, path);
  return text === null ? null : JSON.parse(text);
}

/** The catalog the branch serves now, empty when it serves none. One that is
 *  there but unreadable fails the run, so it is never replaced by one that forgot it. */
export async function publishedCatalog(gh: GitHub, branch: string): Promise<Catalog> {
  const body = await readJson(gh, branch, 'catalog.json');
  return body === null ? { schema: 2, modules: [] } : Catalog.parse(body);
}

async function knownVersions(gh: GitHub, branch: string, id: string) {
  const read = ModuleRecord.safeParse(await readJson(gh, branch, `m/${id}.json`));
  return read.success ? { versions: read.data.versions, distTags: read.data.distTags } : undefined;
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ENTITIES[c] ?? c);
}

function landingPage(name: string, base: string): string {
  const title = escapeHtml(name);
  const url = escapeHtml(`${base}/registry.json`);
  return [
    '<!doctype html>',
    '<meta charset="utf-8">',
    `<title>${title}</title>`,
    '<link rel="kroma-modules" href="registry.json">',
    `<h1>${title}</h1>`,
    `<p>A KROMA module registry. Add <code>${url}</code> under Admin &gt; Modules &gt; Registries.</p>`,
    '',
  ].join('\n');
}

/** What the branch will hold once the catalog is published: every registry
 *  document with each module's earlier versions kept, a landing page that
 *  points a browser at the registry, and `.nojekyll`. */
export async function pagesFiles(
  gh: GitHub,
  target: { branch: string; base: string },
  catalog: Catalog,
): Promise<Map<string, string>> {
  const descriptor = RegistryDescriptor.safeParse(
    await readJson(gh, target.branch, 'registry.json'),
  );
  const name = descriptor.success ? descriptor.data.name : gh.repo;
  const known = new Map<string, KnownVersions | undefined>(
    await Promise.all(
      catalog.modules.map(
        async (m) => [m.id, await knownVersions(gh, target.branch, m.id)] as const,
      ),
    ),
  );
  const documents = registryDocuments({
    name,
    base: target.base,
    modules: catalog.modules,
    known: (id) => known.get(id),
  });
  const files = new Map([...documents].map(([path, value]) => [path, documentText(value)]));
  files.set('index.html', landingPage(name, target.base));
  files.set('.nojekyll', '\n');
  return files;
}
