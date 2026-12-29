import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { join } from '#site/components/download/links.component';
import { TARGET_IDS, type TargetId } from '#site/lib/release-targets';
import type { SiteRelease } from '#site/lib/releases';
import { DesktopFamily } from './desktop.component';
import { MobileFamily } from './mobile.component';
import { NasFamily } from './nas.component';
import { TvFamily } from './tv.component';

const page = vi.hoisted((): { release: SiteRelease | null; channel: string } => ({
  release: null,
  channel: 'stable',
}));

vi.mock('#site/components/download/channel', () => ({
  useDownloadRelease: () => page.release,
  useDownloadChannel: () => page.channel,
}));
vi.mock('#site/components/download/image-channels.component', () => ({ IMAGE: 'kroma' }));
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

function choose(family: ReactElement, device: string) {
  render(family);
  fireEvent.click(screen.getByRole('button', { name: device }));
}

beforeEach(() => {
  page.release = carrying(...TARGET_IDS);
  page.channel = 'stable';
});

describe('the downloads of a device', () => {
  it.each([
    ['Samsung', [...files('tizen', 'tizen-web'), '/docs/samsung-tv']],
    ['LG', [...files('webos'), '/docs/lg-tv']],
    ['Android TV', [join.playGroup, '/beta/android']],
    ['Apple TV', [join.testflight, join.testflightCanary]],
    ['Steam Deck', [...files('steamdeck'), '/docs/steam-deck']],
  ])('are its own on a television: %s', (device, expected) => {
    choose(<TvFamily />, device);

    expect(new Set(links())).toEqual(new Set(expected));
  });

  it.each([
    ['iPhone & iPad', [join.testflight, join.testflightCanary]],
    ['Android', [join.playGroup, '/beta/android']],
  ])('are its own on a phone: %s', (device, expected) => {
    choose(<MobileFamily />, device);

    expect(links()).toEqual(expected);
  });

  it.each([
    ['macos', files('macos')],
    ['windows', files('windows-exe', 'windows-msi')],
    ['linux', files('linux-appimage', 'linux-deb')],
  ] as const)('are its own on a computer: %s', (platform, expected) => {
    render(<DesktopFamily platform={platform} />);

    expect(new Set(links())).toEqual(new Set([...expected, '/docs/desktop']));
  });
});

describe('the server on a NAS', () => {
  it('starts with Docker, at the version of the release', () => {
    render(<NasFamily />);

    expect(screen.getByText(/kroma:0\.1\.40/)).toBeDefined();
    expect(links()).toEqual([]);
  });

  it.each([
    [['synology'], 'DSM 7 · x86-64'],
    [['synology', 'synology-arm'], 'DSM 7 · x86-64 & ARM64'],
  ] as const)('offers the Synology packages the release has: %j', (targets, badge) => {
    page.release = carrying(...targets);

    choose(<NasFamily />, 'Synology NAS');

    expect(screen.getByText(badge)).toBeDefined();
    expect(links()).toEqual(files(...targets));
  });

  it('asks for the address of a server to open in the browser, and leads back to Docker', () => {
    choose(<NasFamily />, 'Web browser');
    expect(screen.getByRole('textbox')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Set up with Docker' }));

    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('a file the release does not have', () => {
  it('is said to be missing, beside the older releases', () => {
    page.release = carrying('windows-msi');

    render(<DesktopFamily platform="windows" />);

    expect(links()).toEqual(expect.arrayContaining(['/download/archive', ...files('windows-msi')]));
  });

  it('is left out when another one stands before it', () => {
    page.release = carrying('windows-exe');

    render(<DesktopFamily platform="windows" />);

    expect(new Set(links())).toEqual(new Set([...files('windows-exe'), '/docs/desktop']));
  });
});
