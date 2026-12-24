import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const out = process.argv[2] ?? '/tmp/lag-out';
const bundles = process.argv[3] ?? '/tmp/bundles';
const load = createRequire(import.meta.url);
const found = readdirSync('node_modules/.bun').find((name) => name.startsWith('@jridgewell+trace-mapping'));
const { TraceMap, originalPositionFor } = load(
  join(process.cwd(), 'node_modules/.bun', found ?? '', 'node_modules/@jridgewell/trace-mapping'),
);
const pad = (text: unknown, width: number) => String(text).padEnd(width);

function results(folder: string) {
  const file = join(folder, 'result.jsonl');
  return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : [];
}

function kind(source: string): string {
  const at = source.replace(/^.*?(packages|clients|node_modules)\//, '$1/');
  if (/react-native-renderer|ReactFabric|\/react\/|\/scheduler\//.test(source)) return 'react';
  if (/node_modules\/\.bun\/([^/]+)/.test(source)) {
    const name = /node_modules\/\.bun\/(@?[^@/+]+(\+[^@/]+)?)/.exec(source)?.[1] ?? '';
    return name.replace('+', '/');
  }
  const own = /(packages\/ui\/src\/(core|lib|components)|packages\/[^/]+|clients\/[^/]+)/.exec(at);
  return own?.[1] ?? 'other';
}

function profile(file: string, map: unknown) {
  const trace = JSON.parse(readFileSync(file, 'utf8'));
  const frames = trace.stackFrames as Record<string, { name: string; line?: string; column?: string; parent?: string }>;
  const named = new Map<string, { name: string; source: string }>();
  const lookup = (id: string) => {
    const known = named.get(id);
    if (known) return known;
    const frame = frames[id];
    const text = frame.name;
    const spot = /:(\d+):(\d+)\)?$/.exec(text);
    const line = Number(spot?.[1] ?? frame.line ?? 0);
    const column = Number(spot?.[2] ?? frame.column ?? 0);
    const real = map && line > 0 ? originalPositionFor(map, { line, column: Math.max(0, column - 1) }) : null;
    const short = text.replace(/\(.*$/, '');
    const value = real?.source
      ? { name: `${short} ${real.source.replace(/^.*?\/(?=packages|clients|node_modules)/, '').replace(/node_modules\/\.bun\/[^/]+\/node_modules\//, '')}:${real.line}`, source: real.source }
      : { name: text.slice(0, 70), source: '' };
    named.set(id, value);
    return value;
  };
  const self = new Map<string, number>();
  const total = new Map<string, number>();
  const groups = new Map<string, number>();
  const style = { self: 0, total: 0 };
  const add = (into: Map<string, number>, key: string) => into.set(key, (into.get(key) ?? 0) + 1);
  const samples = trace.samples as { sf: string | number }[];
  let count = 0;
  for (const sample of samples) {
    let id: string | undefined = String(sample.sf);
    if (!frames[id]) continue;
    count += 1;
    const seen = new Set<string>();
    let first = true;
    let grouped = false;
    let styled = false;
    while (id !== undefined && frames[id]) {
      const { name, source } = lookup(id);
      const inStyle = /packages\/ui\/src\/core\//.test(source);
      if (first) {
        add(self, name);
        if (inStyle) style.self += 1;
        first = false;
      }
      if (!grouped && source) {
        add(groups, kind(source));
        grouped = true;
      }
      styled ||= inStyle;
      if (!seen.has(name)) {
        seen.add(name);
        add(total, name);
      }
      id = frames[id].parent === undefined ? undefined : String(frames[id].parent);
    }
    if (!grouped) add(groups, 'engine');
    if (styled) style.total += 1;
  }
  const top = (map: Map<string, number>, many: number) =>
    [...map].sort((a, b) => b[1] - a[1]).slice(0, many).map(([name, n]) => `    ${pad(((n / count) * 100).toFixed(1), 6)}${name.slice(0, 150)}`).join('\n');
  console.log(`  samples ${count}; kit core on the stack ${((style.total / count) * 100).toFixed(1)} %, itself ${((style.self / count) * 100).toFixed(1)} %`);
  console.log(`   by package\n${top(groups, 14)}\n   self\n${top(self, 22)}\n   total\n${top(total, 45)}`);
}

for (const variant of readdirSync(out).filter((name) => existsSync(join(out, name)) && !name.includes('.'))) {
  for (const run of readdirSync(join(out, variant)).filter((name) => /^(fresh|warm)/.test(name)).sort()) {
    console.log(`\n== ${variant} ${run}`);
    for (const row of results(join(out, variant, run))) {
      const threads = Object.entries(row.threads as Record<string, number>).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, ms]) => `${name.replace('com.facebook.react.runtime.', '')} ${Math.round(ms)}`).join(', ');
      console.log(`${pad(row.name, 13)} wall ${pad(row.wall, 6)} ui lost ${pad(row.ui.lost, 5)} >50 ${pad(row.ui.over50, 3)} max ${pad(Math.round(row.ui.longest), 5)} js lost ${pad(row.js.lost, 6)} >50 ${pad(row.js.over50, 3)} max ${pad(Math.round(row.js.longest), 5)} | ${threads} | ${row.memory} MB`);
    }
  }
}
for (const variant of readdirSync(out)) {
  const folder = join(out, variant, 'profile');
  if (!existsSync(folder)) continue;
  const file = join(bundles, variant, 'composed.map');
  const map = existsSync(file) ? new TraceMap(readFileSync(file, 'utf8')) : null;
  for (const name of readdirSync(folder).filter((each) => each.endsWith('.cpuprofile.json')).sort()) {
    console.log(`\n== ${variant} profile ${name.replace('.cpuprofile.json', '')}`);
    try { profile(join(folder, name), map); } catch (error) { console.log(String(error)); }
  }
}
