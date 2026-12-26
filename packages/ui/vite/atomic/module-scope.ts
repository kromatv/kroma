// A module as a static reader sees it: its top-level constants, what it
// imports and from where, what it exports, and how an import lands on disk.
// What those bindings are worth is `evaluate.ts`.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseSync } from 'vite';
import { child, children, nameOf, type Node, optional } from './ast.ts';
import { orUnstatic, Unstatic } from './unstatic.ts';

interface Program {
  body: Node[];
}

export type ImportBinding = { source: string; imported: string };

type ExportBinding = { local: string } | ImportBinding;

/** A module's top-level bindings, as far as a static reader can see them. */
export interface ModuleScope {
  file: string;
  consts: Map<string, Node>;
  imports: Map<string, ImportBinding>;
  exports: Map<string, ExportBinding>;
  exportAll: string[];
}

const MAX_MODULE_CHAIN = 6;

const EXTENSIONS = ['.web.ts', '.web.tsx', '.ts', '.tsx', '/index.ts', '/index.tsx'];

const lang = (file: string) => (file.endsWith('.tsx') ? 'tsx' : 'ts');

/** Parses a module the way the browser build will read it. */
export function parseModule(code: string, file: string): Program {
  return { body: children(parseSync(file, code, { lang: lang(file) }).program, 'body') };
}

/** The top-level `const`s of a declaration that are given a value. */
function constants(declaration: Node): [name: string, init: Node][] {
  if (declaration.type !== 'VariableDeclaration' || declaration.kind !== 'const') {
    return [];
  }
  return children(declaration, 'declarations').flatMap((declarator) => {
    const id = child(declarator, 'id');
    const init = optional(declarator, 'init');
    return id.type === 'Identifier' && init ? [[nameOf(id), init]] : [];
  });
}

const isTyped = (node: Node) => node.importKind === 'type' || node.exportKind === 'type';

function sourceOf(statement: Node): string {
  return nameOf(child(statement, 'source'));
}

function bindImport(scope: ModuleScope, statement: Node): void {
  const source = sourceOf(statement);
  for (const spec of children(statement, 'specifiers').filter((entry) => !isTyped(entry))) {
    const local = nameOf(child(spec, 'local'));
    if (spec.type === 'ImportDefaultSpecifier') {
      scope.imports.set(local, { source, imported: 'default' });
    }
    if (spec.type === 'ImportSpecifier') {
      scope.imports.set(local, { source, imported: nameOf(child(spec, 'imported')) });
    }
  }
}

function bindExport(scope: ModuleScope, statement: Node): void {
  const declaration = optional(statement, 'declaration');
  if (declaration) {
    for (const [name, init] of constants(declaration)) {
      scope.consts.set(name, init);
      scope.exports.set(name, { local: name });
    }
    return;
  }
  const source = statement.source ? sourceOf(statement) : null;
  for (const spec of children(statement, 'specifiers').filter((entry) => !isTyped(entry))) {
    const local = nameOf(child(spec, 'local'));
    const exported = nameOf(child(spec, 'exported'));
    scope.exports.set(exported, source ? { source, imported: local } : { local });
  }
}

const BINDERS: Readonly<Record<string, (scope: ModuleScope, statement: Node) => void>> = {
  VariableDeclaration: (scope, statement) => {
    for (const [name, init] of constants(statement)) {
      scope.consts.set(name, init);
    }
  },
  ImportDeclaration: bindImport,
  ExportNamedDeclaration: bindExport,
  ExportAllDeclaration: (scope, statement) => {
    scope.exportAll.push(sourceOf(statement));
  },
};

/** Reads the bindings a static evaluation may reach. */
export function scopeOf(program: Program, file: string): ModuleScope {
  const scope: ModuleScope = {
    file,
    consts: new Map(),
    imports: new Map(),
    exports: new Map(),
    exportAll: [],
  };
  for (const statement of program.body.filter((entry) => !isTyped(entry))) {
    BINDERS[statement.type]?.(scope, statement);
  }
  return scope;
}

interface Roots {
  repoRoot: string;
}

function withExtension(base: string): string | null {
  if (/\.[cm]?[jt]sx?$/.test(base) && existsSync(base)) {
    return base;
  }
  for (const ext of EXTENSIONS) {
    const candidate = base + ext;
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

const ALIASES: readonly (readonly [prefix: string, dir: string])[] = [
  ['#ui/', 'packages/ui/src/'],
  ['#tv/', 'packages/tv/src/'],
  ['#web/', 'clients/web/src/'],
  ['@kromatv/ui/tokens/', 'packages/ui/src/core/tokens/'],
  ['@kromatv/ui/kit/', 'packages/ui/src/components/'],
];

const EXACT: Readonly<Record<string, string>> = {
  '@kromatv/ui/tokens': 'packages/ui/src/core/tokens/index.ts',
  '@kromatv/ui/kit': 'packages/ui/src/kit.ts',
  '@kromatv/ui': 'packages/ui/src/index.ts',
};

/** Where an import lands on disk, for the specifiers a workspace file may use
 *  to reach a constant; null for anything a static reader does not follow. */
export function resolveModule(specifier: string, from: string, { repoRoot }: Roots): string | null {
  if (specifier.startsWith('.')) {
    return withExtension(resolve(dirname(from), specifier));
  }
  const exact = EXACT[specifier];
  if (exact) {
    return withExtension(join(repoRoot, exact));
  }
  for (const [prefix, dir] of ALIASES) {
    if (specifier.startsWith(prefix)) {
      return withExtension(join(repoRoot, dir, specifier.slice(prefix.length)));
    }
  }
  return null;
}

/**
 * The workspace's modules as static scopes, read once each and again when the
 * file changes, so a dev server sees an edited constant.
 */
export class ModuleLoader {
  private readonly scopes = new Map<string, { mtime: number; scope: ModuleScope }>();

  private readonly roots: Roots;

  constructor(roots: Roots) {
    this.roots = roots;
  }

  resolve(specifier: string, from: string): string | null {
    return resolveModule(specifier, from, this.roots);
  }

  scope(file: string): ModuleScope {
    const mtime = statSync(file).mtimeMs;
    const hit = this.scopes.get(file);
    if (hit?.mtime === mtime) {
      return hit.scope;
    }
    const scope = scopeOf(parseModule(readFileSync(file, 'utf8'), file), file);
    this.scopes.set(file, { mtime, scope });
    return scope;
  }

  /** The initialiser of `name` as `file` exports it, following re-exports. */
  exportOf(file: string, name: string, chain: number): { init: Node; scope: ModuleScope } {
    if (chain > MAX_MODULE_CHAIN) {
      throw new Unstatic(`re-export chain past ${file}`);
    }
    const scope = this.scope(file);
    const binding = scope.exports.get(name);
    if (binding && 'local' in binding) {
      return this.localOf(binding.local, scope, chain);
    }
    if (binding) {
      return this.follow(binding, scope, chain);
    }
    for (const source of scope.exportAll) {
      const found = orUnstatic(
        () => this.follow({ source, imported: name }, scope, chain),
        () => null,
      );
      if (found) {
        return found;
      }
    }
    throw new Unstatic(`${file} does not export ${name}`);
  }

  private localOf(name: string, scope: ModuleScope, chain: number) {
    const init = scope.consts.get(name);
    if (init) {
      return { init, scope };
    }
    const imported = scope.imports.get(name);
    if (!imported) {
      throw new Unstatic(`${name} in ${scope.file} is not a const`);
    }
    return this.follow(imported, scope, chain);
  }

  private follow(binding: ImportBinding, scope: ModuleScope, chain: number) {
    const target = this.resolve(binding.source, scope.file);
    if (!target) {
      throw new Unstatic(`import from ${binding.source}`);
    }
    return this.exportOf(target, binding.imported, chain + 1);
  }
}
