import type { MediaItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from '../media-item.fixture';
import { SmallerUnavailable } from '../prepared';
import type { DownloadEntry } from '../store';
import type { TransferHooks } from '../transfer-hooks';
import type { TransferOrder } from '../transfer-order';
import type { Planning } from './order-planner';

const phone = vi.hoisted(() => ({
  isSmallerQuicker: vi.fn<() => Promise<boolean>>(),
  runTransfer: vi.fn<(client: unknown, order: TransferOrder) => Promise<DownloadEntry>>(),
}));
vi.mock('./quickest', () => ({ isSmallerQuicker: phone.isSmallerQuicker }));
vi.mock('../transfer', () => ({ runTransfer: phone.runTransfer }));

const { OrderPlanner } = await import('./order-planner');

const film = movie([]);
const original: TransferOrder = { item: film, audio: null };
const small: TransferOrder = { item: film, audio: [0], size: 'small' };
const hooks: TransferHooks = { onTask: () => true, onProgress: () => undefined };
const entry: DownloadEntry = {
  itemId: film.id,
  item: film,
  fileUri: 'file:///docs/i1.mp4',
  posterUrl: null,
  backdropUrl: null,
  sizeBytes: 1,
  downloadedAt: '2026-01-01T00:00:00Z',
};

function planner(given: Partial<Planning> = {}) {
  const titles = { keep: vi.fn(), forget: vi.fn() };
  const plan = new OrderPlanner({
    client: fakeClient({}),
    chosen: (_item: MediaItem, size) => (size ? small : original),
    holds: () => true,
    titles,
    video: () => ['hevc'],
    ...given,
  });
  return { plan, titles };
}

const downloaded = () => phone.runTransfer.mock.calls.map(([, order]) => order);

beforeEach(() => {
  phone.isSmallerQuicker.mockReset().mockResolvedValue(true);
  phone.runTransfer.mockReset().mockResolvedValue(entry);
});

describe('what a queued title is downloaded with', () => {
  it('is the smaller version where that one is quicker, and it stays so', async () => {
    const { plan, titles } = planner();

    await expect(plan.planned(film)).resolves.toBe(small);
    expect(titles.keep).toHaveBeenCalledExactlyOnceWith(film, true);
  });

  it('is the original where that one is quicker', async () => {
    phone.isSmallerQuicker.mockResolvedValue(false);
    const { plan, titles } = planner();

    await expect(plan.planned(film)).resolves.toBe(original);
    expect(titles.keep).not.toHaveBeenCalled();
  });

  it('is the original, with no question to the server, where the viewer chooses each time', async () => {
    const { plan } = planner({ video: () => null });

    await expect(plan.planned(film)).resolves.toBe(original);
    expect(phone.isSmallerQuicker).not.toHaveBeenCalled();
  });

  it('is not kept for a title cancelled while the server was asked', async () => {
    const { plan, titles } = planner({ holds: () => false });

    await plan.planned(film);

    expect(titles.keep).not.toHaveBeenCalled();
  });

  it.each<[string, TransferOrder, string[] | null]>([
    ['the viewer chooses each time', original, null],
    ['its size is chosen already', small, ['hevc']],
    ['the phone takes it by itself', { ...original, wifiOnly: true }, ['hevc']],
  ])('is settled without asking when %s', async (_when, order, video) => {
    const { plan } = planner({ chosen: () => order, video: () => video });

    await plan.run(film, hooks);

    expect(plan.settled(film)).toBe(order);
    expect(downloaded()).toEqual([order]);
    expect(phone.isSmallerQuicker).not.toHaveBeenCalled();
  });
});

describe('the download of a queued title', () => {
  it('takes the original when the server cannot make the smaller version after all', async () => {
    phone.runTransfer.mockRejectedValueOnce(new SmallerUnavailable('refused'));
    const { plan, titles } = planner();

    await expect(plan.run(film, hooks)).resolves.toBe(entry);
    expect(downloaded()).toEqual([small, original]);
    expect(titles.forget).toHaveBeenCalledExactlyOnceWith(film.id);
  });

  it('fails with the smaller version when the viewer chose it', async () => {
    const error = new SmallerUnavailable('refused');
    phone.runTransfer.mockRejectedValueOnce(error);
    const { plan } = planner({ chosen: () => small, video: () => null });

    await expect(plan.run(film, hooks)).rejects.toBe(error);
    expect(downloaded()).toEqual([small]);
  });

  it('fails as its transfer does', async () => {
    const error = new Error('truncated');
    phone.runTransfer.mockRejectedValueOnce(error);
    const { plan } = planner();

    await expect(plan.run(film, hooks)).rejects.toBe(error);
    expect(downloaded()).toEqual([small]);
  });
});
