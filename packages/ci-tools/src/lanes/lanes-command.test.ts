import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Event } from '../github/event';
import { main } from './lanes-command';
import type { Graph } from '../rust/rust-affected';

interface Run {
  event: Event;
  files: string[] | 'all';
  graph: Graph;
  sources: Record<string, string>;
}

const run = vi.hoisted((): Run => ({
  event: { kind: 'local' },
  files: [],
  graph: {
    server: ['server:kroma-module-sdk'],
    'server:kroma-module-sdk': [],
    'server:kroma-wasm-test-runner': [],
    'server:kroma-module-audit': ['server:kroma-module-sdk'],
  },
  sources: {
    'packages/tv/src/home.ts': '',
    'packages/tv/src/home.test.ts': "import { home } from './home';\n",
    'packages/tv/src/away.test.ts': '',
  },
}));

vi.mock('../github/event', () => ({
  readEvent: () => run.event,
  readRepo: () => ({ slug: 'a/b' }),
}));
vi.mock('../github/changed-files', () => ({ changedFiles: async () => run.files }));
vi.mock('../affected/tree', async () => {
  const { treeOf } = await import('../affected/tree.fixture');
  return { trackedTree: () => treeOf(run.sources) };
});
vi.mock('../rust/rust-graph', () => ({ dependencyGraph: () => run.graph }));

let log: string[];

function outputs(): { output: string; summary: string } {
  const dir = mkdtempSync(join(tmpdir(), 'lanes-'));
  const output = join(dir, 'output');
  const summary = join(dir, 'summary');
  writeFileSync(output, '');
  writeFileSync(summary, '');
  vi.stubEnv('GITHUB_OUTPUT', output);
  vi.stubEnv('GITHUB_STEP_SUMMARY', summary);
  return { output, summary };
}

const read = (file: string) => readFileSync(file, 'utf8');

beforeEach(() => {
  log = [];
  vi.spyOn(console, 'log').mockImplementation((line: string) => {
    log.push(line);
  });
  run.event = { kind: 'pull_request', number: 1, base: 'a', head: 'b' };
});

afterEach(() => {
  process.exitCode = undefined;
});

describe('--lane', () => {
  it('prints one lane and exits non-zero when the change is not in it', async () => {
    run.files = ['server/crates/kroma-module-sdk/src/lib.rs'];

    await main(['--lane', 'rust']);
    const rust = process.exitCode;
    await main(['--lane', 'android']);

    expect(log).toEqual(['true', 'false']);
    expect(rust).toBe(0);
    expect(process.exitCode).toBe(1);
  });

  it('refuses a lane it does not know', async () => {
    run.files = [];

    await expect(main(['--lane', 'nope'])).rejects.toThrow("unknown lane 'nope'");
  });
});

describe('--json', () => {
  it('prints the files, the lanes and every Rust job the change asks for', async () => {
    run.files = ['server/crates/kroma-module-sdk/src/lib.rs'];

    await main(['--json']);

    expect(JSON.parse(log.join('\n'))).toMatchObject({
      files: run.files,
      lanes: { rust: true },
      tests: [],
      rust: [{ name: 'server' }, { name: 'module host' }, { name: 'server clippy' }],
      modules: ['pages', 'crates', 'components', 'audit'],
    });
  });
});

describe('step outputs', () => {
  it('writes every lane and the Rust jobs, and sums them up on the run page', async () => {
    const files = outputs();
    run.files = ['server/crates/kroma-module-sdk/src/lib.rs'];

    await main([]);

    const output = read(files.output);
    expect(output).toContain('rust=true\n');
    expect(output).toContain('android=false\n');
    expect(output).toContain('rust_shards=[{"name":"server","part":"core"}');
    expect(output).toContain('modules=true\nmodule_legs=["pages","crates","components","audit"]\n');
    const summary = read(files.summary);
    expect(summary).toMatch(/^\*\*Lanes\*\* \(1 file\(s\) changed\): .*rust/);
    expect(summary).toContain('**Rust jobs**: server, module host, server clippy');
    expect(summary).toContain('**kromatv/modules on this SDK**: pages, crates, components, audit');
  });

  it('names the one check of kromatv/modules a change to the kit runs', async () => {
    const files = outputs();
    run.files = ['packages/ui/src/index.ts'];

    await main([]);

    expect(read(files.output)).toContain('modules=true\nmodule_legs=["pages"]\n');
    expect(read(files.summary)).toContain('**kromatv/modules on this SDK**: pages\n');
  });

  it('runs the unit tests the change reaches, on as many machines as they fill', async () => {
    const files = outputs();
    run.files = ['packages/tv/src/home.ts'];

    await main([]);

    expect(read(files.output)).toContain('test_total=1\ntest_shards=[1]\n');
    expect(read(files.summary)).toContain('**Unit tests**: 1 file(s) on 1 machine(s)\n');
  });

  it('runs every unit test of a manual run, whatever changed', async () => {
    const files = outputs();
    run.event = { kind: 'other', name: 'workflow_dispatch' };
    run.files = ['packages/tv/src/home.ts'];

    await main([]);

    expect(read(files.output)).toContain('test_total=8\ntest_shards=[1,2,3,4,5,6,7,8]\n');
    expect(read(files.summary)).toContain('**Unit tests**: every file on 8 machine(s)\n');
  });

  it('runs every Rust job when the changed files cannot be listed', async () => {
    const files = outputs();
    run.files = 'all';

    await main([]);

    const summary = read(files.summary);
    expect(summary).toContain('**Lanes** (every file changed)');
    expect(summary).toContain('**Rust jobs**: server, module host, server clippy');
  });

  it('leaves the Rust jobs off the run page when the change reaches none', async () => {
    const files = outputs();
    run.files = ['docs/ci.md'];

    await main([]);

    const output = read(files.output);
    expect(output).toContain('rust_shards=[]\n');
    expect(output).toContain('modules=false\nmodule_legs=[]\n');
    expect(read(files.summary)).toBe('**Lanes** (1 file(s) changed): none\n');
  });
});
