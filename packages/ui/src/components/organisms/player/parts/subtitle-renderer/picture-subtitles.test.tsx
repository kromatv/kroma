import type { ShownPictures } from '@kromatv/client/media';
import { act, render } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SUB_APPEARANCE } from '#ui/components/organisms/player/lib/subtitle-appearance';
import type { PlayerSub } from '#ui/components/organisms/player/types';
import { declared, layout, measuring } from '#ui/testing';
import { SUBTITLE_LAYER_ID } from './layer-id';
import { SubtitleRenderer } from './subtitle-renderer.component';

const DISC: PlayerSub = {
  index: 2,
  language: 'fra',
  codec: 'pgs',
  url: 'https://media.test/2/60/{nth}?t=1',
  pictures: 60,
  selectable: true,
};

const picture = (png: string) => ({ x: 480, y: 972, width: 960, height: 54, png });

const shown = (from: number, ...pngs: string[]): ShownPictures => ({
  from,
  screen: [1920, 1080],
  ratio: 16 / 9,
  pictures: pngs.map(picture),
});

const FILES = new Map([
  ['https://media.test/2/60/0?t=1', [shown(5_000, 'Zmlyc3Q='), shown(9_000)]],
  ['https://media.test/2/60/1?t=1', [shown(65_000, 'c2Vjb25k')]],
]);

const fetched = vi.fn<(url: string) => Promise<Response>>();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
  fetched.mockImplementation(async (url) => {
    const file = FILES.get(url);
    return file ? Response.json({ shown: file }) : new Response('', { status: 404 });
  });
  vi.stubGlobal('fetch', fetched);
});

afterEach(() => {
  fetched.mockReset();
});

type RendererProps = ComponentProps<typeof SubtitleRenderer>;

const renderer = (over: Partial<RendererProps>) => (
  <SubtitleRenderer
    positionSec={6}
    playing={false}
    subtitles={[DISC]}
    activeIndex={2}
    appearance={DEFAULT_SUB_APPEARANCE}
    clearance={0}
    {...over}
  />
);

const elapse = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

async function mount(over: Partial<RendererProps> = {}) {
  const view = render(renderer(over));
  layout(measuring(view.container), { width: 960, height: 540 });
  await elapse();
  const show = async (next: Partial<RendererProps>) => {
    view.rerender(renderer({ ...over, ...next }));
    await elapse(200);
  };
  return { ...view, show };
}

const layer = () => document.getElementById(SUBTITLE_LAYER_ID);
const drawn = () => layer()?.innerHTML ?? '';
const place = (side: string) => {
  const box = layer();
  return box ? declared(box, side) : null;
};
const asked = () => fetched.mock.calls.map(([url]) => url);

describe('the pictures of a disc', () => {
  it('are drawn at their time, where the disc had them', async () => {
    await mount();

    expect(drawn()).toContain('data:image/png;base64,Zmlyc3Q=');
    expect([place('top'), place('width')]).toEqual(['486px', '480px']);
  });

  it('go when the disc clears the screen', async () => {
    const { show } = await mount();

    await show({ positionSec: 10 });

    expect(layer()).toBeNull();
  });

  it('are read a minute at a time, the next one before it is needed', async () => {
    const { show } = await mount();
    expect(asked()).toEqual(['https://media.test/2/60/0?t=1']);

    await show({ positionSec: 45 });
    await show({ positionSec: 66 });

    expect(drawn()).toContain('c2Vjb25k');
    expect(asked().filter((url) => url.includes('/60/1'))).toHaveLength(1);
  });

  it('give the track up when its first file cannot be read', async () => {
    const onTrackFailed = vi.fn();

    await mount({ positionSec: 200, onTrackFailed });

    expect(onTrackFailed).toHaveBeenCalledWith(2);
  });

  it('keep the track when a file fails once the film is past it', async () => {
    const onTrackFailed = vi.fn();
    const failures: ((reason: Error) => void)[] = [];
    fetched.mockImplementation(() => new Promise((_, reject) => failures.push(reject)));
    const { show } = await mount({ onTrackFailed });

    await show({ positionSec: 66 });
    failures[0]?.(new TypeError('Failed to fetch'));
    await elapse();

    expect(failures).toHaveLength(2);
    expect(onTrackFailed).not.toHaveBeenCalled();
  });

  it('keep the track when a later file cannot be read', async () => {
    const onTrackFailed = vi.fn();
    const { show } = await mount({ onTrackFailed });

    await show({ positionSec: 200 });

    expect(onTrackFailed).not.toHaveBeenCalled();
    expect(layer()).toBeNull();
  });
});
