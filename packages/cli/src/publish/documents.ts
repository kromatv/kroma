import { type KnownVersions, ModuleRecord, RegistryDescriptor } from '@kromatv/registry';
import { Catalog } from '../bundle/catalog';
import { documentText, registryDocuments } from '../commands/registry';
import type { GitHub } from './github';
import type { Home } from './home';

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

function readme(name: string, { address }: Home): string {
  return [
    `# ${name}`,
    '',
    'The modules of this repository, as a registry that KROMA servers read.',
    '`kroma publish` writes this branch: change the module, not these files.',
    '',
    `Add \`${address}\` under **Admin** > **Modules** > **Registries**.`,
    '',
  ].join('\n');
}

function frontPage(name: string, home: Home): [string, string][] {
  return home.site
    ? [
        ['index.html', landingPage(name, home.base)],
        ['.nojekyll', '\n'],
      ]
    : [['README.md', readme(name, home)]];
}

/** What the branch will hold once the catalog is published: every registry
 *  document with each module's earlier versions kept, and a page for whoever
 *  opens it, in GitHub or on the site Pages makes of it. */
export async function registryFiles(
  gh: GitHub,
  home: Home,
  catalog: Catalog,
): Promise<Map<string, string>> {
  const { branch, base } = home;
  const descriptor = RegistryDescriptor.safeParse(await readJson(gh, branch, 'registry.json'));
  const name = descriptor.success ? descriptor.data.name : gh.repo;
  const known = new Map<string, KnownVersions | undefined>(
    await Promise.all(
      catalog.modules.map(async (m) => [m.id, await knownVersions(gh, branch, m.id)] as const),
    ),
  );
  const documents = registryDocuments({
    name,
    base,
    modules: catalog.modules,
    known: (id) => known.get(id),
  });
  const files = [...documents].map(([path, value]) => [path, documentText(value)] as const);
  return new Map([...files, ...frontPage(name, home)]);
}
