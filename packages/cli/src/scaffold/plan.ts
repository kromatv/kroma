import { PUBLIC_NAME } from '@kromatv/module-sdk/shared';
import type { Home } from './place';
import type { Vars } from './render';
import type { Versions } from './versions';

export type Kind = 'full' | 'server' | 'ui';

export interface Answers {
  id: string;
  name: string;
  description: string;
  kind: Kind;
  storage: boolean;
  home: Home;
}

type Shape = Pick<Answers, 'kind' | 'storage' | 'home'>;

/** The npm slug of an id: `tv.acme.notes` → `notes`; `tv.acme.my-notes` → `my-notes`. */
export function slugOf(id: string): string {
  return id.slice(id.lastIndexOf('.') + 1);
}

function pascal(slug: string): string {
  return slug
    .split(/[^a-z0-9]+/i)
    .filter(Boolean)
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join('');
}

function snake(slug: string): string {
  return slug.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
}

function sampleOf({ kind, storage }: Shape): string {
  if (kind === 'ui') {
    return 'page';
  }
  return storage ? 'notes' : 'hello';
}

/** The trees around a module's own code: its README, and what a project of its
 *  own needs that the repository it joins already gives. */
export function shellTrees({ kind, home }: Omit<Shape, 'storage'>): string[] {
  if (home !== 'own') {
    return ['base'];
  }
  const own = ['base', 'checked', 'standalone'];
  return kind === 'ui' ? own : [...own, 'toolchain', 'standalone-server'];
}

/** The template trees a module is rendered from: its shell, then the code to
 *  start from. */
export function treesFor(a: Shape): string[] {
  const sample = `samples/${sampleOf(a)}`;
  const trees = shellTrees(a);
  if (a.kind !== 'server') {
    trees.push('ui', `${sample}/ui`);
  }
  if (a.kind !== 'ui') {
    trees.push('server', `${sample}/server`);
  }
  return trees;
}

const PUBLISHED = { SDK: PUBLIC_NAME, KROMA: 'bunx kroma', DEV_PROFILE: '' };
const CRATES = `node_modules/${PUBLIC_NAME}/rust`;

const HOMES: Record<Home, Vars> = {
  kroma: {
    SDK: '@kromatv/module-sdk',
    SDK_CRATES: '../../../server/crates',
    KROMA: 'bun run kroma',
    DEV_PROFILE: '\n\n[profile.dev]\ndebug = false',
  },
  shared: { ...PUBLISHED, SDK_CRATES: `../../../${CRATES}` },
  own: { ...PUBLISHED, SDK_CRATES: `../${CRATES}` },
};

function layoutOf({ kind, storage }: Shape): string {
  const lines = ['- `module.json`: the manifest'];
  if (kind !== 'ui') {
    lines.push('- `server/`: the component the server runs, and its tests');
  }
  if (storage) {
    lines.push('- `migrations/`: the tables it keeps');
  }
  if (kind !== 'server') {
    lines.push(
      '- `ui/`: the page a KROMA client shows, and its tests',
      '- `locales/`: its texts, by language',
    );
  }
  return lines.join('\n');
}

/** What the templates of `treesFor` take. */
export function templateVars(a: Answers, v: Versions): Vars {
  const slug = slugOf(a.id);
  const crate = `kroma-module-${slug}`;
  const HERE = a.home === 'own' ? '' : ` modules/${a.id}`;
  const project = HOMES[a.home];
  return {
    ID: a.id,
    ...project,
    HERE,
    TESTS:
      a.kind === 'ui' && a.home === 'kroma' ? '' : `\n${project.KROMA} test${HERE}    # its tests`,
    SDK_FEATURES: a.storage ? ', features = ["storage"]' : '',
    LAYOUT: layoutOf(a),
    SLUG: slug,
    NAME: a.name,
    VERSION: '0.1.0',
    PAGE: `${pascal(slug)}Page`,
    STRUCT: `${pascal(slug)}Module`,
    CRATE: crate,
    CRATE_IDENT: snake(crate),
    RUST_CHANNEL: v.rustChannel,
  };
}
