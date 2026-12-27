// Scaffolds a sign-in preset: `bun run server:preset <id> --name … --issuer …
// --docs … --mark <set:name | file.svg | file.png>`. What goes in a preset, and what its
// button may look like, is in
// server/crates/kroma-engine/src/services/sso/presets/README.md.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const PRESETS = new URL('./crates/kroma-engine/src/services/sso/presets/', import.meta.url);

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    name: { type: 'string' },
    label: { type: 'string' },
    issuer: { type: 'string' },
    docs: { type: 'string' },
    console: { type: 'string' },
    mark: { type: 'string' },
    'group-claim': { type: 'string' },
    icon: { type: 'string' },
  },
});

function stop(message: string, code: number): never {
  console.error(message);
  process.exit(code);
}

const [id] = positionals;
const { name, label, issuer, docs, mark, icon } = values;
if (!id || !name || !issuer || !docs || !mark) {
  stop(
    'usage: bun run server:preset <id> --name <name> --issuer <https address> --docs <https address> --mark <set:name | file.svg | file.png>\n' +
      '       [--label <text>] [--console <https address>] [--group-claim <claim>] [--icon <glyph>]',
    2,
  );
}
if (!/^[a-z0-9-]{1,32}$/.test(id)) {
  stop(`"${id}" is not a preset id: lower-case letters, digits and dashes, 32 at most.`, 2);
}

const folder = new URL(`${id}/`, PRESETS);
if (existsSync(folder)) {
  stop(`presets/${id} is already there.`, 1);
}

const today = new Date().toISOString().slice(0, 10);

type Drawn = { mark?: string; body: string | Uint8Array; source: string };

const withNewline = (text: string) => text.replace(/\n?$/, '\n');

async function readMark(from: string): Promise<Drawn> {
  const source = `TODO: where ${from} was downloaded from, and its licence`;
  if (from.endsWith('.png')) {
    return { mark: 'mark.png', body: readFileSync(from), source };
  }
  if (from.endsWith('.svg')) {
    return { body: withNewline(readFileSync(from, 'utf8')), source };
  }
  const address = `https://api.iconify.design/${from.replace(':', '/')}.svg`;
  const answer = await fetch(address);
  if (!answer.ok) {
    throw new Error(`${address} answered ${answer.status}`);
  }
  const svg = (await answer.text()).replace(/(<svg[^>]*?) width="[^"]*" height="[^"]*"/, '$1');
  return {
    body: withNewline(svg),
    source: `Iconify \`${from}\`, via ${address}, read ${today}. TODO: the set's licence`,
  };
}

const drawn = await readMark(mark);
const manifest = {
  name,
  label,
  icon,
  issuer,
  groupClaim: values['group-claim'],
  console: values.console,
  docs,
  mark: drawn.mark,
  sources: { mark: drawn.source, issuer: `${docs}, read ${today}` },
};

mkdirSync(folder, { recursive: true });
writeFileSync(new URL('preset.json', folder), `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(new URL(drawn.mark ?? 'mark.svg', folder), drawn.body);

console.log(`presets/${id} written. Finish its sources, then check it:`);
console.log('  cd server && cargo test -p kroma-engine presets');
