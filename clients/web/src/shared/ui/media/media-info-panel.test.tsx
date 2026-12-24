// @vitest-environment jsdom

import { QueryClient } from '@tanstack/react-query';
import { act, cleanup, screen } from '@testing-library/react';
import { createCallable } from 'react-call';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { press, settled, showOnStage } from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { measure } from '#web/shared/ui/page/measure.fixture';
import { ENGLISH, HEVC, mediaFile as file } from './file.fixture';
import { MediaInfoPanel } from './media-info-panel.component';

const MediaInfoModal = createCallable(MediaInfoPanel);

async function open(answer: () => Promise<Response>) {
  vi.stubGlobal('fetch', answer);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await showOnStage(<MediaInfoModal />, { runtime: createWebTestRuntime({}, () => cache) });
  const closed = vi.fn();
  await act(async () => {
    void MediaInfoModal.call({ id: 'it1', title: 'Dune' }).then(closed);
    await settled();
  });
  return closed;
}

async function openOn(over: Parameters<typeof mediaItem>[0]) {
  const closed = await open(() => Promise.resolve(Response.json(mediaItem(over))));
  await screen.findAllByText(/^(Subtitles|File analysis pending.|This file will not open.)$/);
  measure(900);
  return closed;
}

afterEach(async () => {
  await press('Close');
  cleanup();
  vi.unstubAllGlobals();
});

describe('the details of a file', () => {
  it('names the file, then where it is in the library', async () => {
    await openOn({ files: [file()] });

    expect(screen.getByText('Dune (2021).mkv')).toBeTruthy();
    expect(screen.getByText('Films/Dune (2021).mkv')).toBeTruthy();
  });

  it('gives its container, its size and its length', async () => {
    await openOn({ files: [file()] });

    expect(screen.getByText('MKV')).toBeTruthy();
    expect(screen.getByText('39.1 GB')).toBeTruthy();
    expect(screen.getByText('2 h 35 min')).toBeTruthy();
  });

  it('draws a dash for a size and a length nobody measured', async () => {
    await openOn({ files: [file({ size: null, durationMs: null })] });

    expect(screen.getAllByText('-')).toHaveLength(2);
  });

  it('writes the picture on one line', async () => {
    await openOn({ files: [file()] });

    expect(screen.getByText('H.265 · 3840×2160 · HDR · 10 bit')).toBeTruthy();
  });

  it('leaves out of the picture what the file does not say', async () => {
    await openOn({
      files: [file({ video: { ...HEVC, width: null, hdr: false, bitDepth: null } })],
    });

    expect(screen.getByText('H.265')).toBeTruthy();
  });

  it('lists each audio track and marks the default one', async () => {
    await openOn({ files: [file()] });

    expect(screen.getByText('French · EAC3 · 5.1 · VFF')).toBeTruthy();
    expect(screen.getByText('English · AAC · 2.0')).toBeTruthy();
    expect(screen.getAllByText('Default')).toHaveLength(1);
  });

  it('reads the one audio track of a file recorded before the list existed', async () => {
    await openOn({ files: [file({ audio: ENGLISH, audioTracks: [] })] });

    expect(screen.getByText('English · AAC · 2.0')).toBeTruthy();
  });

  it('lists each subtitle track by its language and its codec', async () => {
    await openOn({
      files: [
        file({
          subtitles: [
            { language: 'fre', codec: 'subrip' },
            { language: null, codec: 'ass' },
          ],
        }),
      ],
    });

    expect(screen.getByText('French · SUBRIP')).toBeTruthy();
    expect(screen.getByText('ASS')).toBeTruthy();
  });

  it('tells the forced track from the full one of the same language', async () => {
    const french = { language: 'fre', codec: 'subrip' };
    await openOn({
      files: [
        file({ subtitles: [french, { ...french, forced: true }, { ...french, title: 'SDH' }] }),
      ],
    });

    expect(screen.getAllByText('French · SUBRIP')).toHaveLength(2);
    expect(screen.getByText('French · SUBRIP · SDH')).toBeTruthy();
    expect(screen.getAllByText('Forced')).toHaveLength(1);
  });

  it('says so when a file has no picture, no sound and no subtitles', async () => {
    await openOn({ files: [file({ video: null, audioTracks: [], subtitles: [] })] });

    expect(screen.getAllByText('-')).toHaveLength(2);
    expect(screen.getByText('None')).toBeTruthy();
  });

  it('says the analysis is pending while nothing has read the file', async () => {
    await openOn({ files: [file({ probed: false })] });

    expect(screen.getByText('File analysis pending.')).toBeTruthy();
    expect(screen.queryByText('Subtitles')).toBeNull();
  });

  it('gives the reason a file will not open', async () => {
    await openOn({ files: [file({ probed: false, unreadable: 'moov atom not found' })] });

    expect(screen.getByText('This file will not open.')).toBeTruthy();
    expect(screen.getByText('moov atom not found')).toBeTruthy();
    expect(screen.queryByText('File analysis pending.')).toBeNull();
  });
});

describe('a title with several files', () => {
  const CUTS = [
    { id: 'theatrical', name: null, durationMs: null },
    { id: 'extended', name: 'Extended', durationMs: 13_680_000 },
    { id: 'lost', name: 'Lost', durationMs: null },
  ];

  it('numbers them and names the cut each one holds', async () => {
    await openOn({ files: [file(), file({ id: 'f2', edition: 'Extended' })] });

    expect(screen.getByText('#1')).toBeTruthy();
    expect(screen.getByText('#2')).toBeTruthy();
    expect(screen.getByText('Extended')).toBeTruthy();
  });

  it('does not number a file that is the only one', async () => {
    await openOn({ files: [file()] });

    expect(screen.queryByText('#1')).toBeNull();
  });

  it('files each under its cut, with the length of the cut', async () => {
    await openOn({
      files: [
        file({ id: 'f1', editionId: 'extended' }),
        file({ id: 'f2', editionId: 'theatrical' }),
      ],
      editions: CUTS,
    });

    expect(document.body.textContent).toMatch(/Standard edition.*#2.*Extended3 h 48 min.*#1/);
  });

  it('leaves out a cut no file holds', async () => {
    await openOn({
      files: [
        file({ id: 'f1', editionId: 'extended' }),
        file({ id: 'f2', editionId: 'theatrical' }),
      ],
      editions: CUTS,
    });

    expect(screen.queryByText('Lost')).toBeNull();
  });

  it('gives no heading to the only cut a title has', async () => {
    await openOn({
      files: [file({ editionId: 'extended' })],
      editions: CUTS,
    });

    expect(screen.queryByText('Extended')).toBeNull();
    expect(screen.queryByText('#1')).toBeNull();
  });
});

describe('the media details', () => {
  it('describes the title itself when the server lists no file for it', async () => {
    await openOn({ container: 'mp4', video: HEVC, audioTracks: [ENGLISH] });

    expect(screen.getByText('Unknown file')).toBeTruthy();
    expect(screen.getByText('MP4')).toBeTruthy();
    expect(screen.getByText('English · AAC · 2.0')).toBeTruthy();
  });

  it('waits for the title without saying it has no file', async () => {
    await open(() => new Promise(() => undefined));

    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByText('No file for this element.')).toBeNull();
  });

  it('says there is no file when the title cannot be read', async () => {
    await open(() => Promise.resolve(new Response(null, { status: 500 })));

    expect(await screen.findByText('No file for this element.')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('closes from its button', async () => {
    const closed = await openOn({ files: [file()] });

    await press('Close');

    expect(closed).toHaveBeenCalledOnce();
  });
});
