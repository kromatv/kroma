import { type ESTree, parseSync } from 'vite';
import { oncePerSource } from '../once-per-source.ts';

/** Where a binding comes from when another module declares it. */
export interface Reexport {
  source: string;
  imported: string;
}

/** One key of a namespace object, and the identifier it holds if it holds one. */
export interface Part {
  key: string;
  value: string | null;
}

/** What a top-level binding is, as far as naming goes. */
export type Declared =
  | { kind: 'function' }
  | { kind: 'namespace'; parts: Part[] }
  | { kind: 'other' };

/** A module's runtime exports, imports and top-level declarations. */
export interface ModuleShape {
  exports: Map<string, { local: string } | Reexport>;
  exportAll: string[];
  imports: Map<string, Reexport>;
  declared: Map<string, Declared>;
  /** Whether it does more than import, declare and export. */
  runs: boolean;
}

type Statement = ESTree.Program['body'][number];

/** PascalCase with at least one lowercase letter, so `Dialog` and not `KROMA`. */
export const PASCAL = /^[A-Z](?=[A-Za-z0-9]*[a-z])[A-Za-z0-9]*$/;

const OTHER: Declared = { kind: 'other' };

const FUNCTION_LIKE = new Set(['ArrowFunctionExpression', 'FunctionExpression', 'CallExpression']);

const TYPES = new Set(['TSInterfaceDeclaration', 'TSTypeAliasDeclaration']);

const nameOf = (node: ESTree.ModuleExportName) =>
  node.type === 'Literal' ? node.value : node.name;

function partOf(property: ESTree.ObjectPropertyKind): Part | null {
  if (property.type !== 'Property' || property.computed || property.method) {
    return null;
  }
  const { key, value, kind } = property;
  if (kind !== 'init' || key.type !== 'Identifier' || !PASCAL.test(key.name)) {
    return null;
  }
  return { key: key.name, value: value.type === 'Identifier' ? value.name : null };
}

function declaredOf(init: ESTree.Expression): Declared {
  if (FUNCTION_LIKE.has(init.type)) {
    return { kind: 'function' };
  }
  if (init.type !== 'ObjectExpression' || init.properties.length === 0) {
    return OTHER;
  }
  const parts = init.properties.map(partOf);
  return parts.every((part) => part !== null) ? { kind: 'namespace', parts } : OTHER;
}

function takenApart(shape: ModuleShape, pattern: ESTree.BindingPattern): string[] {
  const parts = pattern.type === 'ObjectPattern' ? pattern.properties : [];
  return parts.flatMap((part) => {
    if (part.type !== 'Property' || part.value.type !== 'Identifier') {
      return [];
    }
    shape.declared.set(part.value.name, OTHER);
    return [part.value.name];
  });
}

function declare(shape: ModuleShape, decl: ESTree.Declaration): string[] {
  if (decl.type === 'FunctionDeclaration' && decl.id) {
    shape.declared.set(decl.id.name, { kind: 'function' });
    return [decl.id.name];
  }
  if (decl.type === 'ClassDeclaration' && decl.id) {
    shape.declared.set(decl.id.name, OTHER);
    return [decl.id.name];
  }
  if (decl.type !== 'VariableDeclaration') {
    return [];
  }
  return decl.declarations.flatMap(({ id, init }) => {
    if (id.type !== 'Identifier') {
      return takenApart(shape, id);
    }
    const kind = decl.kind === 'const' && init ? declaredOf(init) : OTHER;
    shape.declared.set(id.name, kind);
    return [id.name];
  });
}

function bindImport(shape: ModuleShape, stmt: ESTree.ImportDeclaration): void {
  if (stmt.importKind === 'type') {
    return;
  }
  shape.runs ||= stmt.specifiers.length === 0;
  for (const spec of stmt.specifiers) {
    if (spec.type === 'ImportSpecifier' && spec.importKind !== 'type') {
      shape.imports.set(spec.local.name, {
        source: stmt.source.value,
        imported: nameOf(spec.imported),
      });
    }
    if (spec.type === 'ImportDefaultSpecifier') {
      shape.imports.set(spec.local.name, { source: stmt.source.value, imported: 'default' });
    }
  }
}

function bindExport(shape: ModuleShape, stmt: ESTree.ExportNamedDeclaration): void {
  if (stmt.exportKind === 'type') {
    return;
  }
  for (const name of stmt.declaration ? declare(shape, stmt.declaration) : []) {
    shape.exports.set(name, { local: name });
  }
  const source = stmt.source?.value;
  for (const spec of stmt.specifiers) {
    if (spec.exportKind === 'type') {
      continue;
    }
    const local = nameOf(spec.local);
    shape.exports.set(nameOf(spec.exported), source ? { source, imported: local } : { local });
  }
}

function bindWhole(shape: ModuleShape, stmt: ESTree.ExportAllDeclaration): void {
  if (stmt.exportKind !== 'type' && !stmt.exported) {
    shape.exportAll.push(stmt.source.value);
  }
}

function bind(shape: ModuleShape, stmt: Statement): void {
  if (stmt.type === 'ExportNamedDeclaration') {
    bindExport(shape, stmt);
  } else if (stmt.type === 'ExportAllDeclaration') {
    bindWhole(shape, stmt);
  } else if (stmt.type === 'ImportDeclaration') {
    bindImport(shape, stmt);
  } else if (stmt.type === 'VariableDeclaration' || stmt.type === 'FunctionDeclaration') {
    declare(shape, stmt);
  } else if (!TYPES.has(stmt.type)) {
    shape.runs = true;
  }
}

const lang = (file: string) => (file.endsWith('.tsx') ? 'tsx' : 'ts');

/** Reads the shape of one module; a module that does not parse has none. */
export const shapeOf = oncePerSource((code: string, file: string): ModuleShape => {
  const shape: ModuleShape = {
    exports: new Map(),
    exportAll: [],
    imports: new Map(),
    declared: new Map(),
    runs: false,
  };
  const { program, errors } = parseSync(file, code, { lang: lang(file) });
  if (errors.length === 0) {
    for (const stmt of program.body) {
      bind(shape, stmt);
    }
  }
  return shape;
});
