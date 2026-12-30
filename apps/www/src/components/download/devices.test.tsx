import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { join } from '#site/components/download/links.component';
import type { DownloadChannel } from '#site/lib/download-channel';
import type { DeviceId } from '#site/lib/download-devices';
import { leftToRight } from '#site/lib/left-to-right';
import { TARGET_IDS, type TargetId } from '#site/lib/release-targets';
import type { SiteRelease } from '#site/lib/releases';
import { m } from '#site/paraglide/messages';
import { DEVICE_FACES } from './devices';

interface Page {
  channel: DownloadChannel;
  stable: SiteRelease | null;
  canary: SiteRelease | null;
}

const page = vi.hoisted((): Page => ({ channel: 'stable', stable: null, canary: null }));

vi.mock('#site/components/download/channel', async () => {
  const { offerFor } = await import('#site/lib/download-channel');
  return {
    useDownloadRelease: () => page[page.channel],
    useDownloadChannel: () => ({ channel: page.channel }),
    useOffer: (target: TargetId) => offerFor(target, page, page.channel),
  };
});
vi.mock('#site/components/localized-link', () => ({
  L: ({ to, children }: Readonly<{ to: string; children: string }>) => <a href={to}>{children}</a>,
}));

const carrying = (...targets: readonly TargetId[]): SiteRelease => ({
  version: '0.1.40',
  tag: 'v0.1.40',
  publishedAt: null,
  notesUrl: '',
  downloads: targets.map((target) => ({
    target,
    name: target,
    url: `https://files.example/${target}`,
    bytes: 1,
    sha256: null,
    builtAt: null,
  })),
});

const files = (...targets: readonly TargetId[]) =>
  targets.map((target) => `https://files.example/${target}`);

const links = () => screen.queryAllByRole('link').map((link) => link.getAttribute('href'));

const images = () => document.body.textContent.match(/kroma:(?:latest|[\d.]+)/g);

function show(device: DeviceId) {
  const { Words } = DEVICE_FACES[device];
  render(<Words />);
}

beforeEach(() => {
  Object.assign(page, { channel: 'stable', stable: carrying(...TARGET_IDS), canary: null });
});

describe('what a device is offered', () => {
  it.each<[DeviceId, string[]]>([
    ['samsung', [...files('tizen', 'tizen-web'), '/docs/samsung-tv']],
    ['lg', [...files('webos'), '/docs/lg-tv']],
    ['android-tv', [join.playGroup, '/beta/android', ...files('androidtv'), '/docs/android-tv']],
    ['apple-tv', [join.testflight, '/docs/apple-tv']],
    ['steam-deck', [...files('steamdeck'), '/docs/steam-deck']],
    ['iphone', [join.testflight, '/docs/mobile']],
    ['android', [join.playGroup, '/beta/android', ...files('android'), '/docs/mobile']],
    ['macos', [...files('macos'), '/docs/desktop']],
    ['windows', [...files('windows-exe', 'windows-msi'), '/docs/desktop']],
    ['linux', [...files('steamdeck', 'linux-deb'), '#steam-deck', '/docs/desktop']],
    ['browser', []],
    ['docker', ['/docs/docker']],
    ['synology', [...files('synology', 'synology-arm'), '#docker', '/docs/synology']],
  ])('is its own app and its own guide: %s', (device, expected) => {
    show(device);

    expect(links()).toEqual(expected);
  });

  it.each<[DeviceId, string[]]>([
    ['iphone', [join.testflightCanary, '/docs/mobile']],
    ['apple-tv', [join.testflightCanary, '/docs/apple-tv']],
    ['android', [...files('android'), '/docs/mobile']],
  ])('comes from the canary channel once it is chosen: %s', (device, expected) => {
    Object.assign(page, { channel: 'canary', canary: carrying(...TARGET_IDS) });

    show(device);

    expect(links()).toEqual(expected);
  });

  it('is a field for the address of a server in a browser', () => {
    show('browser');

    expect(screen.getByRole('textbox')).toBeDefined();
  });
});

describe('the image of the server', () => {
  it('is the version of the release in the stable channel', () => {
    show('docker');

    expect(images()).toEqual(['kroma:0.1.40', 'kroma:0.1.40']);
  });

  it('follows every change in the canary channel', () => {
    page.channel = 'canary';

    show('docker');

    expect(images()).toEqual(['kroma:latest', 'kroma:latest']);
  });

  it('can be built from the source code too', () => {
    show('source');

    expect(links()).toEqual([expect.stringContaining('/server/README.md')]);
  });
});

describe('a file the release does not have', () => {
  it('is said to be missing, beside the older releases', () => {
    page.stable = carrying('linux-deb');

    show('linux');

    expect(links()).toEqual([
      '/download/archive',
      ...files('linux-deb'),
      '#steam-deck',
      '/docs/desktop',
    ]);
  });

  it('is left out when another one stands before it', () => {
    page.stable = carrying('steamdeck');

    show('linux');

    expect(links()).toEqual([...files('steamdeck'), '#steam-deck', '/docs/desktop']);
  });

  it('is the desktop app of the release where the new one is only on the canary channel', () => {
    page.stable = carrying('linux-appimage');
    page.canary = carrying('steamdeck');

    show('linux');

    expect(links()).toEqual([...files('linux-appimage'), '#steam-deck', '/docs/desktop']);
  });

  it('is offered from the canary channel, with the word on it, when only that one has it', () => {
    page.stable = carrying('tizen');
    page.canary = carrying('steamdeck');

    show('steam-deck');

    expect(links()).toEqual([...files('steamdeck'), '/docs/steam-deck']);
    expect(screen.getByText(`Canary · ${leftToRight('.AppImage · 0.0 MB')}`)).toBeDefined();
    expect(
      screen.getByText(m.download_only_canary({ platform: 'Linux, Steam Deck' })),
    ).toBeDefined();
  });
});
