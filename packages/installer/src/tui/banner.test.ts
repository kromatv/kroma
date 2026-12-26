import { intro, note } from '@clack/prompts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bannerText, invocation, showBanner } from './banner';

vi.mock('@clack/prompts', () => ({ intro: vi.fn(), note: vi.fn() }));
vi.mock('./ansi', () => ({ style: { bold: (text: string) => text, dim: (text: string) => text } }));

beforeEach(() => {
  vi.stubEnv('npm_command', undefined);
  vi.stubEnv('npm_lifecycle_event', undefined);
});

describe('invocation', () => {
  it.each([
    ['npx and the published package', { npm_command: 'exec' }, 'npx @kromatv/installer'],
    ['the repository script', { npm_lifecycle_event: 'tv' }, 'bun run tv'],
    ['the binary', {}, 'kroma-tv'],
  ])('names %s when that is what ran it', (_, env, typed) => {
    Object.entries(env).forEach(([name, value]) => vi.stubEnv(name, value));

    expect(invocation()).toBe(typed);
  });
});

describe('bannerText', () => {
  it('puts the version beside the wordmark', () => {
    expect(bannerText('0.1.40', 'kroma-tv')[1]).toContain('TV installer 0.1.40');
  });

  it('leaves the version out when the run has none', () => {
    expect(bannerText(undefined, 'kroma-tv')[1]).toMatch(/TV installer$/);
  });

  it('lines the commands up under one another, typed as this run was started', () => {
    const help = bannerText(undefined, 'npx @kromatv/installer').slice(3);

    expect(help).toEqual([
      'npx @kromatv/installer update   update every TV installed from here',
      'npx @kromatv/installer --help   every command and option',
      'ctrl-c                          quit at any time',
    ]);
  });
});

describe('showBanner', () => {
  it('prints the wordmark, then says what the installer asks and how to get help', () => {
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => void printed.push(line));

    showBanner('0.1.40');

    expect(printed[0]).toContain('█▄▀ █▀█ █▀█ █▀▄▀█ ▄▀█');
    expect(intro).toHaveBeenCalledWith('Installs KROMA on the TVs on this network');
    expect(vi.mocked(note).mock.calls[0]?.[1]).toBe('How it works');
    expect(vi.mocked(note).mock.calls[0]?.[0]).toContain('kroma-tv update');
  });
});
