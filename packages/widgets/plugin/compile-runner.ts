import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { compileBundle, kromaTokens, type WidgetDefinition } from '../src/index.ts';

const Entry = z.object({
  widgets: z.array(z.custom<WidgetDefinition>((value) => typeof value === 'object')),
});

const [entry, out] = process.argv.slice(2);
if (!entry || !out) {
  throw new Error('usage: bun compile-runner.ts <widgets entry> <out.json>');
}
const { widgets } = Entry.parse(await import(pathToFileURL(resolve(entry)).href));
writeFileSync(out, `${JSON.stringify(compileBundle(widgets, kromaTokens()))}\n`);
