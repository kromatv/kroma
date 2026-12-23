import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeApiClient } from '../api/api-client';
import { buildComponent } from '../cargo';
import { buildFrontend } from '../fe/build';
import type { Project } from '../project';
import { uploadBundle } from '../server';
import { Loop } from './dev-loop';
import type { Part } from './dev-watch';

vi.mock('../cargo', () => ({ buildComponent: vi.fn(() => Promise.resolve('/module.wasm')) }));
vi.mock('../api/api-client', () => ({ writeApiClient: vi.fn(() => Promise.resolve(null)) }));
vi.mock('../fe/build', () => ({ buildFrontend: vi.fn(() => Promise.resolve(true)) }));
vi.mock('../server', () => ({ uploadBundle: vi.fn(() => Promise.resolve('')) }));
vi.mock('../slot-types', () => ({ writeSlotTypes: () => null }));
vi.mock('../bundle/pack', () => ({ packForDev: () => ({ path: '/notes.kmod', file: 'n.kmod' }) }));
vi.mock('./i18n', () => ({ writeMessageTypes: () => undefined }));

const server = { url: 'http://localhost:4040', token: 'session', throwaway: true, web: null };

let project: Project;
const said: unknown[] = [];

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-dev-loop-'));
  const manifest = { id: 'tv.acme.notes', name: 'Notes', version: '0.1.0' };
  project = { dir, manifest, server: null, ui: null };
  said.length = 0;
  vi.clearAllMocks();
  vi.spyOn(console, 'log').mockImplementation((line) => said.push(line));
  vi.spyOn(console, 'error').mockImplementation((line) => said.push(line));
});

afterEach(() => rmSync(project.dir, { recursive: true, force: true }));

function start() {
  const onInstalled = vi.fn(() => Promise.resolve());
  const loop = new Loop({ project, server, targetDir: '/target', onInstalled });
  const build = async (...parts: Part[]) => {
    loop.request(parts);
    await loop.idle();
  };
  return { build, onInstalled };
}

function migration(sql: string): void {
  mkdirSync(join(project.dir, 'migrations'), { recursive: true });
  writeFileSync(join(project.dir, 'migrations', '0001_notes.sql'), sql);
}

describe('Loop', () => {
  it('builds the half that changed, and only packs for the icon', async () => {
    const { build } = start();

    await build('server');
    await build('ui');
    await build('bundle');

    expect(buildComponent).toHaveBeenCalledTimes(1);
    expect(buildFrontend).toHaveBeenCalledTimes(1);
    expect(uploadBundle).toHaveBeenCalledTimes(3);
  });

  it('builds what is saved during a build once it is over', async () => {
    const { build } = start();

    const first = build('server');
    await Promise.all([first, build('ui')]);

    expect(buildComponent).toHaveBeenCalledTimes(1);
    expect(buildFrontend).toHaveBeenCalledTimes(1);
    expect(uploadBundle).toHaveBeenCalledTimes(2);
  });

  it('says what it installed, and in how long', async () => {
    const { build } = start();

    await build('bundle');

    expect(said).toContainEqual(expect.stringMatching(/ n\.kmod in \d{1,4}ms$/));
  });

  it('builds the page with a server change that moved its client, in one install', async () => {
    vi.mocked(writeApiClient).mockResolvedValueOnce('ui/src/api.gen.ts');
    const { build } = start();

    await build('server');

    expect(buildFrontend).toHaveBeenCalledTimes(1);
    expect(uploadBundle).toHaveBeenCalledTimes(1);
  });

  it('builds both halves for a contract', async () => {
    const { build } = start();

    await build('points');

    expect(buildComponent).toHaveBeenCalledTimes(1);
    expect(buildFrontend).toHaveBeenCalledTimes(1);
  });

  it('says the module is there once it first installs, not when a build fails', async () => {
    vi.mocked(buildComponent).mockRejectedValueOnce(new Error('cargo build failed'));
    const { build, onInstalled } = start();

    await build('server');
    expect(onInstalled).not.toHaveBeenCalled();
    await build('server');
    await build('server');

    expect(onInstalled).toHaveBeenCalledTimes(1);
    expect(said).toContainEqual(expect.stringContaining('cargo build failed'));
  });

  it('builds nothing while a migration is not locked, and names the command that locks it', async () => {
    migration('CREATE TABLE notes (id TEXT);');
    const { build } = start();

    await build('server');

    expect(buildComponent).not.toHaveBeenCalled();
    expect(said).toContainEqual(expect.stringContaining('`kroma check --fix` locks it'));
  });

  it('warns that the server already ran a migration that changed', async () => {
    migration('CREATE TABLE notes (id TEXT);');
    const { build } = start();
    await build('bundle');

    migration('CREATE TABLE notes (id TEXT, body TEXT);');
    await build('bundle');

    expect(said).toContainEqual(expect.stringContaining('already ran migrations/0001_notes.sql'));
  });
});
