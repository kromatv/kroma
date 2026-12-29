import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadChannel } from '#site/lib/download-channel';
import type { SiteRelease } from '#site/lib/releases';
import { m } from '#site/paraglide/messages';
import { ChannelToggle } from './channel-toggle.component';

interface Page {
  channel: DownloadChannel;
  release: SiteRelease | null;
}

const page = vi.hoisted((): Page => ({ channel: 'stable', release: null }));
const choose = vi.hoisted(() => vi.fn());

vi.mock('#site/components/download/channel', () => ({
  useDownloadChannel: () => ({ channel: page.channel, choose }),
  useDownloadRelease: () => page.release,
}));

const RELEASE: SiteRelease = {
  version: '0.1.40',
  tag: 'v0.1.40',
  publishedAt: '2026-12-24T10:00:00Z',
  notesUrl: 'https://notes.example/v0.1.40',
  downloads: [],
};

const notes = (name: string) => screen.getByRole('link', { name }).getAttribute('href');

beforeEach(() => {
  Object.assign(page, { channel: 'stable', release: RELEASE });
  choose.mockReset();
});

describe('ChannelToggle', () => {
  it('names the stable release, with its date and its notes', () => {
    render(<ChannelToggle />);

    expect(screen.getByText('v0.1.40')).toBeDefined();
    expect(screen.getByText(/2026/).getAttribute('datetime')).toBe(RELEASE.publishedAt);
    expect(notes(m.download_release_notes())).toBe(RELEASE.notesUrl);
    expect(screen.queryByText(m.download_channel_canary_note())).toBeNull();
  });

  it('says what canary is, and what changed in it', () => {
    page.channel = 'canary';

    render(<ChannelToggle />);

    expect(screen.getByText(m.download_channel_canary_note())).toBeDefined();
    expect(notes(m.download_release_notes_canary())).toBe(RELEASE.notesUrl);
    expect(screen.queryByText('v0.1.40')).toBeNull();
  });

  it('leaves out a date that nobody knows', () => {
    page.release = { ...RELEASE, publishedAt: null };

    render(<ChannelToggle />);

    expect(screen.queryByText(/2026/)).toBeNull();
    expect(screen.getByText('v0.1.40')).toBeDefined();
  });

  it('still lets the reader choose while there is no release to name', () => {
    page.release = null;
    render(<ChannelToggle />);

    fireEvent.click(screen.getByText(m.download_channel_canary()));

    expect(screen.queryByRole('link')).toBeNull();
    expect(choose).toHaveBeenCalledWith('canary');
  });
});
