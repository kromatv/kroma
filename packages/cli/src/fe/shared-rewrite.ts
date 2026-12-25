import { sharedKey, WHOLE_NAMESPACE } from '@kromatv/module-sdk/shared';
import type { Import } from 'es-module-lexer';
import { MagicString } from 'magic-string';
import { fieldsOf, namesTaken, takeBraces, takeNamespace } from './import-clause';
import { note, type Reads } from './shared-reads';

export const HELPER = 'virtual:kroma-shared';
export const HELPER_FN = '__kroma_shared';

export const KIT_HELPER = `${HELPER}/kit`;
export const KIT_HELPER_FN = '__kroma_kit';

const KIT = '@kromatv/ui/kit';

const WRITES_STYLES = new Set(['style', 'styles', 'sv', 'svFor', WHOLE_NAMESPACE]);

export interface Rewritten {
  /** Null when the file imports nothing the host provides. */
  source: MagicString | null;
  taken: Reads;
}

/** `code` with every import of a package the host provides turned into a read from its global. */
export function rewriteShared(code: string, imports: readonly Import[]): Rewritten {
  const source = new MagicString(code);
  const taken: Reads = new Map();
  let count = 0;
  let writesStyles = false;
  for (const imported of imports) {
    const key = imported.specifier ? sharedKey(imported.specifier) : null;
    if (!key) {
      continue;
    }
    const statement = code.slice(imported.importStart, imported.importEnd);
    const read =
      imported.type === 'dynamic' ? readLater(key) : readNow(statement, key, `__ks${count}`);
    note(taken, key, read.names);
    writesStyles ||= needsKitHelper(key, read.names);
    source.overwrite(imported.importStart, imported.importEnd, read.text);
    count += 1;
  }
  if (count === 0) {
    return { source: null, taken };
  }
  if (writesStyles) {
    source.prepend(`import { ${KIT_HELPER_FN} } from ${JSON.stringify(KIT_HELPER)};\n`);
  }
  source.prepend(`import { ${HELPER_FN} } from ${JSON.stringify(HELPER)};\n`);
  return { source, taken };
}

interface Read {
  names: string[];
  text: string;
}

const needsKitHelper = (key: string, names: readonly string[]) =>
  key === KIT && names.some((name) => WRITES_STYLES.has(name));

function readOf(key: string, names: readonly string[]): string {
  const read = `${HELPER_FN}(${JSON.stringify(key)})`;
  return needsKitHelper(key, names) ? `${KIT_HELPER_FN}(${read})` : read;
}

function readLater(key: string): Read {
  const names = [WHOLE_NAMESPACE];
  return { names, text: `Promise.resolve(${readOf(key, names)})` };
}

function readNow(statement: string, key: string, tmp: string): Read {
  const rewrite = statement.startsWith('export') ? rewriteReexport : rewriteImport;
  const names = namesTaken(statement);
  return { names, text: rewrite(statement, readOf(key, names), tmp) };
}

/** `{ a, b as c }` → the destructuring pattern that reads it off a namespace. */
function pattern(braces: string): string {
  const fields = fieldsOf(braces).map(([name, alias]) => (alias ? `${name}: ${alias}` : name));
  return `{ ${fields.join(', ')} }`;
}

function rewriteImport(statement: string, read: string, tmp: string): string {
  const take = `const ${tmp} = ${read};`;
  const afterImport = statement.slice('import'.length).trimStart();
  if (afterImport.startsWith("'") || afterImport.startsWith('"')) {
    return `${read};`;
  }
  const fromAt = statement.lastIndexOf(' from ');
  if (!statement.startsWith('import') || fromAt < 0) {
    throw new Error(`cannot rewrite: ${statement}`);
  }
  const lines = [take];
  const [braces, afterBraces] = takeBraces(statement.slice('import'.length, fromAt).trim());
  if (braces) {
    lines.push(`const ${pattern(braces)} = ${tmp};`);
  }
  const [ns, afterNs] = takeNamespace(afterBraces);
  if (ns) {
    lines.push(`const ${ns} = ${tmp};`);
  }
  const def = afterNs.replaceAll(',', '').trim();
  if (def) {
    lines.push(`const ${def} = ${tmp}.default;`);
  }
  return lines.join(' ');
}

function rewriteReexport(statement: string, read: string, tmp: string): string {
  const take = `const ${tmp} = ${read};`;
  const [braces] = takeBraces(statement);
  if (!braces) {
    throw new Error(`\`${statement}\` is not supported for a package the host provides`);
  }
  const fields = fieldsOf(braces).map(
    ([name, alias]) => `export const ${alias ?? name} = ${tmp}.${name};`,
  );
  return [take, ...fields].join(' ');
}
