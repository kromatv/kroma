import { describe, expect, it } from 'vitest';
import { browserCommand } from './open-browser';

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
