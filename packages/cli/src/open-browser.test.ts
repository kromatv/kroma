import { describe, expect, it } from 'vitest';
import { browserCommand } from './open-browser';

const LINK = 'http://kroma.local:4040/connect?code=4821';

describe('browserCommand', () => {
  it('uses open on macOS', () => {
    expect(browserCommand(LINK, 'darwin')).toEqual(['open', [LINK]]);
  });

  it('uses start with an empty window title on Windows', () => {
    expect(browserCommand(LINK, 'win32')).toEqual(['cmd', ['/c', 'start', '', LINK]]);
  });

  it('uses xdg-open everywhere else', () => {
    expect(browserCommand(LINK, 'linux')).toEqual(['xdg-open', [LINK]]);
  });
});
