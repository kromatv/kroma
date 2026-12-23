// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SUB_APPEARANCE } from '#ui/components/organisms/player/lib/subtitle-appearance';
import type { PlayerSub } from '#ui/components/organisms/player/types';
import { declared } from '#ui/testing';
import { SUBTITLE_LAYER_ID, SubtitleRenderer } from './subtitle-renderer.component';

const vtt = (line: string) => `WEBVTT

00:00:00.000 --> 00:00:20.000
${line}

00:00:30.000 --> 00:00:40.000
${line} again
`;

const TOO_LARGE = 8 * 1024 * 1024 + 1;

const track = (index: number, url: string | null): PlayerSub => ({
  index,
  language: 'eng',
  codec: 'webvtt',
  url,
  selectable: true,
});

const TRACKS = [
  track(0, 'https://media.test/en.vtt'),
  track(4, 'https://media.test/fr.vtt'),
  track(5, null),
];

const fetched = vi.fn<(url: string) => Promise<Response>>();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
  fetched.mockImplementation(async (url) => new Response(vtt(url.includes('fr') ? 'fr' : 'en')));
  vi.stubGlobal('fetch', fetched);
});

afterEach(() => {
  cleanup();
  fetched.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type RendererProps = ComponentProps<typeof SubtitleRenderer>;

const renderer = (over: Partial<RendererProps>) => (
  <SubtitleRenderer
    positionSec={5}
    playing={false}
    subtitles={TRACKS}
    activeIndex={0}
    appearance={DEFAULT_SUB_APPEARANCE}
    clearance={0}
    {...over}
  />
);

async function elapse(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function mount(over: Partial<RendererProps> = {}) {
  const view = render(renderer(over));
  await elapse();
  const show = async (next: Partial<RendererProps>) => {
    view.rerender(renderer({ ...over, ...next }));
    await elapse(200);
  };
  return { ...view, show };
}

const layer = () => document.getElementById(SUBTITLE_LAYER_ID);

describe('the track SubtitleRenderer draws', () => {
  it('draws nothing while no track is on', async () => {
    await mount({ activeIndex: null });

    expect(layer()).toBeNull();
    expect(fetched).not.toHaveBeenCalled();
  });

  it.each([5, 9])('asks for nothing when track %i has no file to read', async (activeIndex) => {
    const onTrackFailed = vi.fn();
    await mount({ activeIndex, onTrackFailed });

    expect(fetched).not.toHaveBeenCalled();
    expect(onTrackFailed).not.toHaveBeenCalled();
  });

  it('draws the only line of a track', async () => {
    fetched.mockResolvedValue(new Response('WEBVTT\n\n00:00:00.000 --> 00:00:20.000\nalone\n'));

    await mount();

    expect(screen.getByText('alone')).toBeTruthy();
  });

  it('takes its line away when the subtitles are turned off', async () => {
    const { show } = await mount();
    expect(screen.getByText('en')).toBeTruthy();

    await show({ activeIndex: null });

    expect(layer()).toBeNull();
  });

  it('reads a track once, however often it comes back', async () => {
    const { show } = await mount();
    await show({ activeIndex: 4 });
    expect(screen.getByText('fr')).toBeTruthy();

    await show({ activeIndex: 0 });

    expect(screen.getByText('en')).toBeTruthy();
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it('follows a seek backwards', async () => {
    const { show } = await mount({ positionSec: 35, seekNonce: 0 });
    expect(screen.getByText('en again')).toBeTruthy();

    await show({ positionSec: 5, seekNonce: 1 });

    expect(screen.getByText('en')).toBeTruthy();
  });

  it('leaves the picture empty between two lines', async () => {
    const { show } = await mount();

    await show({ positionSec: 25 });

    expect(layer()).toBeNull();
  });
});

describe('a track SubtitleRenderer cannot read', () => {
  it.each<[string, () => Promise<Response>]>([
    ['the server refuses it', async () => new Response('', { status: 404 })],
    ['the network fails', async () => Promise.reject(new Error('offline'))],
    ['it holds no line', async () => new Response('WEBVTT\n')],
    [
      'it says it is too large',
      async () => new Response(vtt('en'), { headers: { 'content-length': String(TOO_LARGE) } }),
    ],
    ['it is too large', async () => new Response(vtt('en').padEnd(TOO_LARGE))],
  ])('tells the player which one when %s', async (_why, answer) => {
    const onTrackFailed = vi.fn();
    fetched.mockImplementation(answer);

    await mount({ activeIndex: 4, onTrackFailed });
    await vi.waitFor(() => expect(onTrackFailed).toHaveBeenCalled());

    expect(onTrackFailed.mock.calls).toEqual([[4]]);
    expect(layer()).toBeNull();
  });

  it('takes the largest file it allows', async () => {
    fetched.mockImplementation(
      async () =>
        new Response(vtt('en').padEnd(TOO_LARGE - 1), {
          headers: { 'content-length': String(TOO_LARGE - 1) },
        }),
    );

    await mount();

    await vi.waitFor(async () => {
      await elapse();
      expect(screen.getByText('en')).toBeTruthy();
    });
  });

  it('says nothing of a track the viewer has already left', async () => {
    const onTrackFailed = vi.fn();
    let answer: ((response: Response) => void) | undefined;
    fetched.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    const { show } = await mount({ onTrackFailed });

    await show({ activeIndex: 4 });
    answer?.(new Response('', { status: 404 }));
    await elapse();

    expect(onTrackFailed).not.toHaveBeenCalled();
    expect(screen.getByText('fr')).toBeTruthy();
  });

  it('stays empty where nobody listens for the failure', async () => {
    fetched.mockImplementation(async () => new Response('', { status: 500 }));

    await mount();

    expect(layer()).toBeNull();
  });
});

describe('the look of the line SubtitleRenderer draws', () => {
  it('sits at the foot of the picture, or on top of the controls', async () => {
    const { show } = await mount();
    expect(declared(layer() ?? document.body, 'bottom')).toBe('9%');

    await show({ clearance: 120 });

    expect(declared(layer() ?? document.body, 'bottom')).toBe('120px');
  });

  it('sits in a window of its own once the viewer gave it one', async () => {
    const { show } = await mount();
    const line = screen.getByText('en');
    expect(line.parentElement).toBe(layer());

    await show({
      appearance: { ...DEFAULT_SUB_APPEARANCE, windowColor: '#0000FF', windowOpacity: 40 },
    });

    const box = screen.getByText('en').parentElement;
    expect(box?.parentElement).toBe(layer());
    expect(declared(box ?? document.body, 'background-color')).toBe('rgba(0, 0, 255, 0.4)');
  });
});
