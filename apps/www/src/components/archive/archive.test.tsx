import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TargetId } from '#site/lib/release-targets';
import type { SiteDownload } from '#site/lib/releases';
import { m } from '#site/paraglide/messages';
import { ArchiveFilters } from './archive-filters.component';
import { ArchiveList } from './archive-list.component';
import { type Published, useArchive } from './use-archive.hook';

vi.mock('#site/lib/live-downloads', () => ({ fetchLatestDownloads: vi.fn(async () => []) }));

const file = (target: TargetId, version: string): SiteDownload => ({
  target,
  name: `KROMA-${target}-${version}`,
  url: `https://kroma.tv/KROMA-${target}-${version}`,
  bytes: 1000,
  sha256: null,
  builtAt: null,
});

const releases: Published['releases'] = Array.from({ length: 20 }, (_, at) => {
  const version = `0.1.${20 - at}`;
  return {
    version,
    tag: `v${version}`,
    publishedAt: null,
    downloads:
      at === 0 ? [file('tizen', version), file('webos', version)] : [file('tizen', version)],
    notesUrl: `https://github.com/kromatv/kroma/releases/tag/v${version}`,
  };
});
const canary: Published['canary'] = [
  { version: null, builtAt: '2026-12-01T10:00:00Z', downloads: [file('tizen', 'canary')] },
];

function Page() {
  const archive = useArchive({ releases, canary });
  return (
    <>
      <ArchiveFilters {...archive} />
      <ArchiveList {...archive} />
    </>
  );
}

const showing = (shown: number, total: number) =>
  screen.getByText(m.archive_showing({ showing: String(shown), total: String(total) }));
const choose = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
const more = () => screen.queryByRole('button', { name: m.archive_load_more() });

beforeEach(() => {
  history.replaceState(null, '', '/download/archive');
});

describe('the archive', () => {
  it('shows the newest builds, and the rest on request', () => {
    render(<Page />);
    expect(showing(15, 20)).toBeDefined();

    fireEvent.click(more() ?? document.body);

    expect(showing(20, 20)).toBeDefined();
    expect(more()).toBeNull();
  });

  it('keeps the builds for one device', () => {
    render(<Page />);

    fireEvent.change(screen.getByLabelText(m.archive_platform_label()), {
      target: { value: 'LG' },
    });
    expect(showing(1, 1)).toBeDefined();
    fireEvent.change(screen.getByLabelText(m.archive_platform_label()), { target: { value: '' } });

    expect(showing(15, 20)).toBeDefined();
  });

  it('says so when no version matches', () => {
    render(<Page />);

    fireEvent.change(screen.getByLabelText(m.archive_search_label()), { target: { value: '9.9' } });

    expect(screen.getByText(m.archive_no_match())).toBeDefined();
  });

  it('switches to the test builds and back, and keeps the choice in the address', async () => {
    render(<Page />);

    await choose(m.download_channel_canary());
    expect(location.search).toBe('?channel=canary');
    expect(showing(1, 1)).toBeDefined();
    expect(screen.getByText(m.download_channel_canary_note())).toBeDefined();

    await choose(m.download_channel_stable());
    expect(location.search).toBe('');
    expect(showing(15, 20)).toBeDefined();
  });
});
