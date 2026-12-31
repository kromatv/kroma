#!/usr/bin/env bun
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { LINEUP } from './apps/lineup';
import { SECTIONS } from './list';
import { gather } from './report/gather';

const Line = z.object({
  what: z.string(),
  detail: z.string(),
  state: z.string().optional(),
  link: z.url().optional(),
});
const Words = z.object({ found: z.array(Line), hands: z.array(Line) });

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'report' },
    title: { type: 'string', default: 'KROMA on every app' },
    build: { type: 'string', default: '' },
    words: { type: 'string' },
  },
});

const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const order = [...LINEUP.keys()];
const apps = gather(resolve(positionals[0] ?? 'trials'), out).sort(
  (a, b) => order.indexOf(a.key) - order.indexOf(b.key),
);
const words =
  values.words === undefined || !existsSync(values.words)
    ? { found: [], hands: [] }
    : Words.parse(JSON.parse(readFileSync(values.words, 'utf8')));
const sections = SECTIONS.map(({ title, checks }) => ({
  title,
  checks: Object.entries(checks)
    .filter(([id]) => apps.some(({ marks }) => marks[id] !== undefined))
    .map(([id, sentence]) => ({ id, sentence })),
}));
const day = new Date().toLocaleDateString('en-GB', { dateStyle: 'long' });
const data = { title: values.title, build: values.build, day, sections, apps, ...words };
const page = readFileSync(join(import.meta.dirname, 'report', 'page.html'), 'utf8');
const json = JSON.stringify(data).replaceAll('<', '\\u003c');
writeFileSync(
  join(out, 'index.html'),
  page.replace('id="data">null', () => `id="data">${json}`),
);
process.stdout.write(`${join(out, 'index.html')}\n`);
