import { byCodeUnit } from '../sort';
import type { ApiRoute, ApiTable, JsonSchema } from './api-table';
import { quoted, refName, refsOf, zodSource } from './zod-source';

const HEADER = `// Written by the kroma CLI from the routes this module's server declares.
// \`kroma dev\`, \`kroma build\` and \`kroma check\` refresh it. Do not edit.`;

type BodyKind = 'fields' | 'value' | null;

function pascal(name: string): string {
  return name
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
}

function segments(path: string): string[] {
  return path.split('/').filter(Boolean);
}

function ordered(types: ApiTable['types']): string[] {
  const done: string[] = [];
  const visiting = new Set<string>();
  const visit = (name: string) => {
    if (done.includes(name)) {
      return;
    }
    if (visiting.has(name)) {
      throw new Error(
        `the type ${name} refers to itself, which the generated client cannot declare`,
      );
    }
    visiting.add(name);
    const schema = types[name];
    for (const ref of schema ? refsOf(schema) : []) {
      visit(ref);
    }
    visiting.delete(name);
    done.push(name);
  };
  for (const name of Object.keys(types).sort(byCodeUnit)) {
    visit(name);
  }
  return done;
}

function declaration(name: string, schema: JsonSchema): string {
  const body = zodSource(schema);
  const multiline = body.startsWith('z.object({ ')
    ? `z.object({\n  ${body.slice('z.object({ '.length, -' })'.length).replaceAll(', ', ',\n  ')},\n})`
    : body;
  return `export const ${name} = ${multiline};\nexport type ${name} = z.infer<typeof ${name}>;`;
}

function bodyKind(route: ApiRoute, table: ApiTable): BodyKind {
  if (!route.body) {
    return null;
  }
  const ref = refName(route.body);
  const resolved = ref ? table.types[ref] : route.body;
  return resolved?.type === 'object' && resolved.properties ? 'fields' : 'value';
}

function paramFields(route: ApiRoute): string[] {
  return route.params.map(({ name, schema }) => {
    const scalar = schema.type === 'integer' || schema.type === 'number' ? 'number' : 'string';
    return `${name}: ${scalar}`;
  });
}

function inputType(route: ApiRoute, kind: BodyKind, body: string): string {
  const fields = paramFields(route);
  if (kind === 'value') {
    fields.push(`body: ${body}`);
  }
  const parts = [fields.length ? `{ ${fields.join('; ')} }` : '', kind === 'fields' ? body : ''];
  const input = parts.filter(Boolean).join(' & ');
  return input || 'void';
}

function touches(route: ApiRoute, table: ApiTable): string[] {
  const own = segments(route.path);
  const names = new Set(route.params.map((param) => param.name));
  return table.routes
    .filter((read) => read.method === 'GET' && read.answer)
    .filter((read) => read.params.every((param) => names.has(param.name)))
    .map((read) => read.path)
    .filter((path) => segments(path).every((segment, index) => own[index] === segment));
}

function queryHook(route: ApiRoute, answer: JsonSchema): string {
  const fields = paramFields(route);
  const signature = fields.length ? `params: { ${fields.join('; ')} }` : '';
  const passed = fields.length ? ', params' : '';
  return `export function use${pascal(route.name)}(${signature}) {
  return useModuleQuery({ path: ${quoted(route.path)}, answer: ${zodSource(answer)} }${passed});
}`;
}

interface Named {
  schema: string;
  type: string;
  declaration: string;
}

const NONE: Named = { schema: 'null', type: 'void', declaration: '' };

function localName(route: ApiRoute, role: string): string {
  const camel = route.name.replaceAll(/_(\w)/g, (_match, letter: string) => letter.toUpperCase());
  return `${camel}${role}`;
}

function named(schema: JsonSchema, local: string): Named {
  const ref = refName(schema);
  if (ref) {
    return { schema: ref, type: ref, declaration: '' };
  }
  const declared = `const ${local} = ${zodSource(schema)};\n\n`;
  return { schema: local, type: `z.infer<typeof ${local}>`, declaration: declared };
}

function listOf(items: readonly string[]): string {
  return `[${items.map(quoted).join(', ')}]`;
}

function mutationHook(route: ApiRoute, table: ApiTable): string {
  const kind = bodyKind(route, table);
  const answer = route.answer ? named(route.answer, localName(route, 'Answer')) : NONE;
  const body = route.body ? named(route.body, localName(route, 'Body')) : NONE;
  const bodyLiteral = kind ? `'${kind}'` : 'null';
  const hook = `export function use${pascal(route.name)}() {
  return useModuleMutation<${inputType(route, kind, body.type)}, ${answer.type}>({
    method: ${quoted(route.method)},
    path: ${quoted(route.path)},
    params: ${listOf(route.params.map((param) => param.name))},
    body: ${bodyLiteral},
    answer: ${answer.schema},
    touches: ${listOf(touches(route, table))},
  });
}`;
  return `${answer.declaration}${body.declaration}${hook}`;
}

function hookOf(route: ApiRoute, table: ApiTable): string | null {
  if (route.method !== 'GET') {
    return mutationHook(route, table);
  }
  return route.answer ? queryHook(route, route.answer) : null;
}

function checkNames(routes: readonly ApiRoute[]): void {
  const seen = new Set<string>();
  for (const route of routes) {
    if (seen.has(route.name)) {
      throw new Error(`two routes are named ${route.name}; the generated hooks need one each`);
    }
    seen.add(route.name);
  }
}

function uses(code: string, name: string): boolean {
  const unquoted = code.replaceAll(/'(?:[^'\\]|\\.)*'/g, "''");
  return new RegExp(String.raw`\b${name}[(<.]`).test(unquoted);
}

function importsOf(code: string, sdk: string): string[] {
  const hooks = ['useModuleMutation', 'useModuleQuery'].filter((hook) => uses(code, hook));
  const sdkLine = hooks.length ? [`import { ${hooks.join(', ')} } from '${sdk}';`] : [];
  return uses(code, 'z') ? [...sdkLine, "import { z } from 'zod';"] : sdkLine;
}

/** A module's `api.gen.ts`: a zod schema and a type for every type its routes
 *  reach, and a hook for every route, over the SDK `sdk` names. */
export function clientSource(table: ApiTable, sdk: string): string {
  checkNames(table.routes);
  const types = ordered(table.types).map((name) => declaration(name, table.types[name] ?? {}));
  const hooks = table.routes.map((route) => hookOf(route, table)).filter((hook) => hook !== null);
  const code = [...types, ...hooks];
  const imports = importsOf(code.join('\n'), sdk).join('\n');
  return `${[HEADER, imports, ...code].filter(Boolean).join('\n\n')}\n`;
}
