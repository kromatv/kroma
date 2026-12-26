import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fakeProgram } from './fake-program.fixture';
import { browserCommand, openBrowser } from './open-browser';

const LINK = 'http://kroma.local:4040/connect?code=4821';

describe('browserCommand', () => {
  it('uses open on macOS', () => {
    expect(browserCommand(LINK, 'darwin')).toEqual(['open', [LINK]]);
  });

  it('hands the link to the URL handler on Windows, never to a command interpreter', () => {
    expect(browserCommand(LINK, 'win32')).toEqual([
      'rundll32',
      ['url.dll,FileProtocolHandler', LINK],
    ]);
  });

  it('uses xdg-open everywhere else', () => {
    expect(browserCommand(LINK, 'linux')).toEqual(['xdg-open', [LINK]]);
  });
});

describe('openBrowser', () => {
  it('hands the link to the program of this machine', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kroma-browser-'));
    const [program] = browserCommand(LINK, process.platform);
    const ran = fakeProgram(dir, program);

    openBrowser(LINK);

    await vi.waitFor(() => expect(ran().at(-1)).toBe(LINK));
  });

  it('stays silent on a machine that has none', async () => {
    vi.stubEnv('PATH', '/nowhere');

    expect(() => openBrowser(LINK)).not.toThrow();
    await new Promise((settle) => setImmediate(settle));
  });
});
