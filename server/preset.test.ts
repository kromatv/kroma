import { beforeEach, expect, it, vi } from 'vitest';

const fs = vi.hoisted(() => ({
  existsSync: vi.fn(),
  mkdirSync: vi.fn(),
  readFileSync: vi.fn(),
  writeFileSync: vi.fn(),
}));
vi.mock('node:fs', () => fs);

const ACME = ['acme', '--name=Acme', '--issuer=https://id.acme.test', '--docs=https://acme.test/docs'];
const SOURCES = { issuer: 'https://acme.test/docs, read 2026-01-02' };
const FACTS = { name: 'Acme', issuer: 'https://id.acme.test', docs: 'https://acme.test/docs' };

beforeEach(() => {
  fs.existsSync.mockReturnValue(false);
  vi.useFakeTimers({ now: new Date('2026-01-02') });
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Error(`exit ${code}`);
  });
});

async function preset(...args: string[]) {
  vi.resetModules();
  process.argv = ['bun', 'preset.ts', ...args];
  await import('./preset.ts');
  return new Map(fs.writeFileSync.mock.calls.map(([url, body]) => [url.href.split('presets/')[1], body]));
}

it.each([
  ['nothing', [], 2, 'usage: bun run server:preset <id>'],
  ['an id no folder can carry', ['Acme!', ...ACME.slice(1), '--mark=a.svg'], 2, 'is not a preset id'],
  ['a preset that exists', [...ACME, '--mark=a.svg'], 1, 'presets/acme is already there.'],
])('refuses %s', async (_, args, code, said) => {
  fs.existsSync.mockReturnValue(true);

  await expect(preset(...args)).rejects.toThrow(`exit ${code}`);

  expect(console.error).toHaveBeenCalledWith(expect.stringContaining(said));
  expect(fs.writeFileSync).not.toHaveBeenCalled();
});

it('writes the preset beside an SVG that ends in a newline', async () => {
  fs.readFileSync.mockReturnValue('<svg/>');

  const written = await preset(...ACME, '--mark=a.svg');

  expect(written.get('acme/mark.svg')).toBe('<svg/>\n');
  expect(JSON.parse(written.get('acme/preset.json'))).toEqual({
    ...FACTS,
    sources: { ...SOURCES, mark: 'TODO: where a.svg was downloaded from, and its licence' },
  });
});

it('names a PNG mark in the preset, with every fact it was given', async () => {
  const facts = ['--label=Sign in', '--icon=key', '--group-claim=roles', '--console=https://c.test'];
  fs.readFileSync.mockReturnValue('png');

  const written = await preset(...ACME, ...facts, '--mark=a.png');

  expect(written.get('acme/mark.png')).toBe('png');
  expect(JSON.parse(written.get('acme/preset.json'))).toMatchObject({
    ...FACTS,
    label: 'Sign in',
    icon: 'key',
    groupClaim: 'roles',
    console: 'https://c.test',
    mark: 'mark.png',
  });
});

it('takes an Iconify mark without its fixed size, and says where it was read', async () => {
  const drawn = '<svg viewBox="0 0 1 1" width="1em" height="1em"/>\n';
  const fetch = vi.fn(async () => new Response(drawn));
  vi.stubGlobal('fetch', fetch);

  const written = await preset(...ACME, '--mark=selfhst:acme');

  const address = 'https://api.iconify.design/selfhst/acme.svg';
  expect(fetch).toHaveBeenCalledWith(address);
  expect(written.get('acme/mark.svg')).toBe('<svg viewBox="0 0 1 1"/>\n');
  expect(JSON.parse(written.get('acme/preset.json')).sources.mark).toBe(
    `Iconify \`selfhst:acme\`, via ${address}, read 2026-01-02. TODO: the set's licence`,
  );
});

it('stops when Iconify does not have the mark', async () => {
  vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));

  await expect(preset(...ACME, '--mark=selfhst:none')).rejects.toThrow('none.svg answered 404');
});
