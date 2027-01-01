import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadChannel } from '#site/lib/download-channel';
import type { DeviceId } from '#site/lib/download-devices';
import { leftToRight } from '#site/lib/left-to-right';
import { TARGET_IDS, TARGETS, type TargetId } from '#site/lib/release-targets';
import type { SiteRelease } from '#site/lib/releases';
import { join } from '#site/lib/store-links';
import { m } from '#site/paraglide/messages';
import { DEVICE_FACES } from './devices';

interface Page {
  channel: DownloadChannel;
  stable: SiteRelease | null;
  canary: SiteRelease | null;
}

const page = vi.hoisted((): Page => ({ channel: 'stable', stable: null, canary: null }));
const stores = vi.hoisted(() => ({ isOnGooglePlay: false }));

vi.mock('#site/components/download/channel', async () => {
  const { offerFor } = await import('#site/lib/download-channel');
  return {
    useDownloadRelease: () => page[page.channel],
    useDownloadChannel: () => ({ channel: page.channel }),
    useOffer: (target: TargetId) => offerFor(target, page, page.channel),
  };
});
vi.mock('#site/lib/baked-stores', () => stores);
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

const NODE = 'https://nodejs.org/';

const links = () => screen.queryAllByRole('link').map((link) => link.getAttribute('href'));

const lineOf = (target: TargetId) =>
  document.querySelector(`a[href="${files(target)[0]}"]`)?.parentElement?.textContent;

const CANARY_COMMAND = 'npx @kromatv/installer --source canary';
const BACK_TO_STABLE = 'npx @kromatv/installer update --source stable';

const commands = () =>
  document.body.textContent.match(/npx @kromatv\/installer(?: update)?(?: --source [a-z]+)?/g);

const images = () => document.body.textContent.match(/kroma:(?:latest|[\d.]+)/g);

function show(device: DeviceId) {
  const { Words } = DEVICE_FACES[device];
  render(<Words />);
}

beforeEach(() => {
  Object.assign(page, { channel: 'stable', stable: carrying(...TARGET_IDS), canary: null });
  stores.isOnGooglePlay = false;
});

describe('what a device is offered', () => {
  it.each<[DeviceId, string[]]>([
    ['samsung', [NODE, ...files('tizen', 'tizen-web'), '/docs/samsung-tv']],
    ['lg', [NODE, ...files('webos'), '/docs/lg-tv']],
    ['android-tv', [...files('androidtv'), '/beta/android', '/docs/android-tv']],
    ['apple-tv', [join.testflight, '/docs/apple-tv']],
    ['steam-deck', [...files('steamdeck'), '/docs/steam-deck']],
    ['iphone', [join.testflight, '/docs/mobile']],
    ['android', [...files('android'), '/beta/android', '/docs/mobile']],
    ['macos', [...files('macos', 'macos-native'), '/docs/desktop']],
    ['windows', [...files('windows-exe', 'windows-msi', 'windows-native'), '/docs/desktop']],
    [
      'linux',
      [...files('linux-appimage', 'linux-deb', 'steamdeck'), '#steam-deck', '/docs/desktop'],
    ],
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
    ['android', [...files('android'), '/beta/android', '/docs/mobile']],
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

describe('a television without a store to install from', () => {
  it.each<DeviceId>(['samsung', 'lg'])('starts with the command that installs it: %s', (device) => {
    show(device);

    expect(commands()).toEqual(['npx @kromatv/installer', 'npx @kromatv/installer']);
  });

  it.each<DeviceId>(['samsung', 'lg'])('installs the canary once it is chosen: %s', (device) => {
    Object.assign(page, { channel: 'canary', canary: carrying(...TARGET_IDS) });

    show(device);

    expect(commands()).toEqual([CANARY_COMMAND, BACK_TO_STABLE, CANARY_COMMAND]);
  });

  it.each<[DeviceId, TargetId, string[]]>([
    ['samsung', 'tizen', files('tizen', 'tizen-web')],
    ['lg', 'webos', files('webos')],
  ])('takes the canary while the release has no app for it: %s', (device, target, offered) => {
    page.stable = carrying(...TARGET_IDS.filter((id) => id !== target));
    page.canary = carrying(target);

    show(device);

    expect(commands()).toEqual([CANARY_COMMAND, BACK_TO_STABLE, CANARY_COMMAND]);
    expect(links()).toEqual([NODE, ...offered, `/docs/${device}-tv`]);
    expect(lineOf(target)).toBe(
      `${m.download_ui_download()} ${leftToRight(TARGETS[target].ext)}Canary · 0.0 MB`,
    );
  });

  it.each<[DownloadChannel, string]>([
    ['stable', 'kroma.tv/tv.apk'],
    ['canary', 'kroma.tv/tv-canary.apk'],
  ])('is given the address to type, in the %s channel', (channel, address) => {
    Object.assign(page, { channel, canary: carrying(...TARGET_IDS) });

    show('android-tv');

    expect(document.body.textContent).toContain(address);
  });
});

describe('an Android device once KROMA is public on Google Play', () => {
  beforeEach(() => {
    stores.isOnGooglePlay = true;
  });

  it.each<[DeviceId, string[]]>([
    ['android', [join.playStore, ...files('android'), '/docs/mobile']],
    ['android-tv', [join.playStore, '/docs/android-tv']],
  ])('installs it from there: %s', (device, expected) => {
    show(device);

    expect(links()).toEqual(expected);
  });

  it('keeps the short address for a television without Google Play', () => {
    show('android-tv');

    expect(document.body.textContent).toContain('kroma.tv/tv.apk');
  });

  it.each<[DeviceId, string[]]>([
    ['android', [...files('android'), '/docs/mobile']],
    ['android-tv', [...files('androidtv'), '/docs/android-tv']],
  ])('still takes the canary from a file: %s', (device, expected) => {
    Object.assign(page, { channel: 'canary', canary: carrying(...TARGET_IDS) });

    show(device);

    expect(links()).toEqual(expected);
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

describe('a second file for the same device', () => {
  it('is called by its extension, said once', () => {
    show('windows');

    expect(lineOf('windows-msi')).toBe(`${m.download_ui_download()} ${leftToRight('.msi')}0.0 MB`);
  });

  it('keeps its extension beside a name of its own', () => {
    show('samsung');

    expect(lineOf('tizen-web')).toBe(`${m.download_tv_samsung_older()}.wgt · 0.0 MB`);
  });
});

describe('a file the release does not have', () => {
  it('is said to be missing, beside the older releases', () => {
    page.stable = carrying('windows-msi');

    show('windows');

    expect(links()).toEqual(['/download/archive', ...files('windows-msi'), '/docs/desktop']);
  });

  it('is left out when another one stands before it', () => {
    page.stable = carrying('windows-exe');

    show('windows');

    expect(links()).toEqual([...files('windows-exe'), '/docs/desktop']);
  });

  it('is offered from the canary channel, with the word on it, when only that one has it', () => {
    page.stable = carrying('tizen');
    page.canary = carrying('steamdeck');

    show('steam-deck');

    expect(links()).toEqual([...files('steamdeck'), '/docs/steam-deck']);
    expect(screen.getByText(`Canary · ${leftToRight('.AppImage · 0.0 MB')}`)).toBeDefined();
    expect(screen.getByText(m.download_only_canary({ platform: 'Steam Deck' }))).toBeDefined();
  });
});
