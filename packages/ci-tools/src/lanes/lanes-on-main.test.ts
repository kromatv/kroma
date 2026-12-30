import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { root } from '../root';
import { main } from './lanes-command';

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(async () => {}) }));
vi.mock('bun', () => ({ $: vi.fn() }));
vi.mock('../rust/rust-graph', () => ({
  dependencyGraph: () => ({ server: [], 'server:kv1': [] }),
}));

const sha = (c: string) => c.repeat(40);

interface GreenRun {
  run_number: number;
  head_sha: string;
  event: string;
}

const green = (run_number: number, head_sha: string, event = 'push'): GreenRun => ({
  run_number,
  head_sha,
  event,
});

let output: string;
let page: string;

function pushOf(before: string, after: string): void {
  const dir = mkdtempSync(join(tmpdir(), 'push-'));
  const payload = join(dir, 'event.json');
  output = join(dir, 'output');
  page = join(dir, 'summary');
  writeFileSync(payload, JSON.stringify({ before, after }));
  writeFileSync(output, '');
  writeFileSync(page, '');
  vi.stubEnv('GITHUB_EVENT_NAME', 'push');
  vi.stubEnv('GITHUB_EVENT_PATH', payload);
  vi.stubEnv('GITHUB_REPOSITORY', 'kromatv/kroma');
  vi.stubEnv('GITHUB_WORKFLOW_REF', 'kromatv/kroma/.github/workflows/synology.yml@refs/heads/main');
  vi.stubEnv('GITHUB_REF_NAME', 'main');
  vi.stubEnv('GITHUB_RUN_NUMBER', '30');
  vi.stubEnv('GITHUB_OUTPUT', output);
  vi.stubEnv('GITHUB_STEP_SUMMARY', page);
}

function github(runs: GreenRun[] | Response, changes: Record<string, string[]>) {
  const fetch = vi.fn(async (url: string) => {
    if (url.includes('/runs?')) {
      return runs instanceof Response ? runs : Response.json({ workflow_runs: runs });
    }
    const range = url.split('/compare/')[1] ?? '';
    return Response.json({ files: (changes[range] ?? []).map((filename) => ({ filename })) });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

const read = (file: string) => readFileSync(file, 'utf8');

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  pushOf(sha('b'), sha('c'));
});

describe('lanes on a push to main', () => {
  it('builds the code of a cancelled run when the push after it is documentation', async () => {
    github([green(28, sha('a'))], {
      [`${sha('b')}...${sha('c')}`]: ['docs/ci.md'],
      [`${sha('a')}...${sha('c')}`]: ['server/src/main.rs', 'docs/ci.md'],
    });

    await main([]);

    expect(read(output)).toContain('synology=true\n');
    expect(read(output)).toContain('rust=true\n');
    expect(read(page)).toContain('Everything since `aaaaaaaaa`, the last run here that passed.');
  });

  it('runs the film tests too for a change to the server alone, so its coverage is whole', async () => {
    github([green(29, sha('b'))], {
      [`${sha('b')}...${sha('c')}`]: ['server/src/main.rs'],
    });

    await main([]);

    expect(read(page)).toContain('**Rust jobs**: server, media, server clippy');
  });

  it('builds nothing when only documentation moved since the last green run', async () => {
    github([green(29, sha('b'))], { [`${sha('b')}...${sha('c')}`]: ['docs/ci.md'] });

    await main([]);

    expect(read(output)).toContain('synology=false\n');
    expect(read(output)).toContain('code=false\n');
  });

  it('asks for the green runs of its own workflow on its own branch', async () => {
    const fetch = github([green(29, sha('b'))], {});

    await main([]);

    expect(fetch.mock.calls[0]?.[0]).toBe(
      'https://api.github.com/repos/kromatv/kroma/actions/workflows/synology.yml/runs?branch=main&status=success&per_page=100',
    );
  });

  it('leaves out a later run, so an old run started again still builds its commit', async () => {
    github([green(31, sha('d')), green(28, sha('a'))], {
      [`${sha('a')}...${sha('c')}`]: ['server/src/main.rs'],
    });

    await main([]);

    expect(read(output)).toContain('synology=true\n');
  });

  it("leaves out a pull request opened from a fork's own main", async () => {
    github([green(29, sha('f'), 'pull_request'), green(28, sha('a'), 'workflow_dispatch')], {
      [`${sha('a')}...${sha('c')}`]: ['server/src/main.rs'],
    });

    await main([]);

    expect(read(output)).toContain('synology=true\n');
  });

  it('runs every lane when no run has passed yet', async () => {
    github([], {});

    await main([]);

    expect(read(output)).toContain('synology=true\n');
    expect(read(page)).toContain('every file changed');
  });

  it('runs every lane when GitHub will not list the runs', async () => {
    github(new Response('', { status: 403 }), {});

    await main([]);

    expect(read(output)).toContain('synology=true\n');
    expect(read(page)).toContain('every file changed');
  });

  it('turns off the lanes the release workflow builds again', async () => {
    github([green(29, sha('b'))], {
      [`${sha('b')}...${sha('c')}`]: ['packages/ui/src/index.ts'],
    });

    await main([]);

    expect(read(output)).toContain('fleet=false\n');
  });
});

describe.each(['ci.yml', 'synology.yml'])('%s', (name) => {
  const workflow = readFileSync(join(root, '.github/workflows', name), 'utf8');

  it('lets a run on main finish', () => {
    const cancels = /^ {2}cancel-in-progress: (.+)$/m.exec(workflow)?.[1];

    expect(["${{ github.event_name == 'pull_request' }}", 'false']).toContain(cancels);
  });

  it('lets the job that picks the lanes read the earlier runs', () => {
    const job = workflow.split(/^ {2}(?=[\w-]+:$)/m).find((text) => text.includes('ci lanes\n'));

    expect(job).toMatch(/^ {4}permissions:\n(?: {6}.+\n)*? {6}actions: read\b/m);
  });
});
