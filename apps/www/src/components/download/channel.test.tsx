import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChannelBuild } from '#site/lib/channels';
import { fetchLatestDownloads } from '#site/lib/live-downloads';
import type { TargetId } from '#site/lib/release-targets';
import { DownloadChannelProvider, useDownloadRelease, useOffer } from './channel';

const { fileFor } = vi.hoisted(() => ({
  fileFor: (target: string) => ({
    target,
    name: target,
    url: `https://files.example/${target}`,
    bytes: 1,
    sha256: null,
    builtAt: null,
  }),
}));

vi.mock('#site/lib/baked-releases', () => ({
  stable: {
    version: '0.1.40',
    tag: 'v0.1.40',
    publishedAt: null,
    notesUrl: '',
    downloads: [fileFor('tizen')],
  },
  canary: [],
}));
vi.mock('#site/lib/live-downloads', () => ({ fetchLatestDownloads: vi.fn() }));

const BUILD: ChannelBuild = {
  version: '0.1.41',
  builtAt: '2026-12-29T12:00:00Z',
  downloads: [{ ...fileFor('steamdeck'), target: 'steamdeck' }],
};

function Offered({ target }: Readonly<{ target: TargetId }>) {
  const offer = useOffer(target);
  const release = useDownloadRelease();
  return <p>{[release?.version, offer?.file.name, offer?.channel].join(' ')}</p>;
}

async function open(address: string, target: TargetId) {
  globalThis.history.replaceState(null, '', address);
  await act(async () =>
    render(
      <DownloadChannelProvider>
        <Offered target={target} />
      </DownloadChannelProvider>,
    ),
  );
}

beforeEach(() => {
  vi.mocked(fetchLatestDownloads).mockReset().mockResolvedValue([BUILD]);
});

describe('the channels of the download page', () => {
  it('asks for nothing when the release has the file', async () => {
    await open('/download', 'tizen');

    expect(screen.getByText('0.1.40 tizen stable')).toBeDefined();
    expect(fetchLatestDownloads).not.toHaveBeenCalled();
  });

  it('looks for the newest canary file when the release has none', async () => {
    await open('/download', 'steamdeck');

    expect(screen.getByText('0.1.40 steamdeck canary')).toBeDefined();
  });

  it('looks for the newest files as soon as the canary channel is chosen', async () => {
    await open('/download?channel=canary', 'steamdeck');

    expect(screen.getByText('0.1.41 steamdeck canary')).toBeDefined();
  });

  it('gives the file of the release for what the canary channel lacks', async () => {
    await open('/download?channel=canary', 'tizen');

    expect(screen.getByText('0.1.41 tizen stable')).toBeDefined();
  });
});
