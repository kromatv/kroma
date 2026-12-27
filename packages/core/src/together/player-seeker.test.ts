import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PlayerSeeker } from './player-seeker';

const later = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function seekerTaking(durationsMs: number[]) {
  const queue = [...durationsMs];
  return new PlayerSeeker({ seek: () => later(queue.shift() ?? 0) }, () => Date.now());
}

async function seekOnce(seeker: PlayerSeeker): Promise<void> {
  const seeking = seeker.seek(0);
  await vi.runAllTimersAsync();
  await seeking;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(10_000);
});

describe('PlayerSeeker', () => {
  it('is busy while a seek runs', () => {
    const seeker = seekerTaking([300]);

    void seeker.seek(0);

    expect(seeker.busy()).toBe(true);
  });

  it('is free again after a seek the player refused', async () => {
    const seeker = new PlayerSeeker({ seek: () => Promise.reject(new Error('gone')) }, Date.now);

    await seekOnce(seeker);

    expect(seeker.busy()).toBe(false);
  });

  it('aims ahead by nothing before its first seek', () => {
    expect(seekerTaking([]).aheadMs()).toBe(0);
  });

  it('aims ahead by how long its first seek took', async () => {
    const seeker = seekerTaking([300]);

    await seekOnce(seeker);

    expect(seeker.aheadMs()).toBe(300);
  });

  it('aims ahead by the average of its seeks, weighted toward the latest', async () => {
    const seeker = seekerTaking([400, 200, 100]);

    await seekOnce(seeker);
    await seekOnce(seeker);
    await seekOnce(seeker);

    expect(seeker.aheadMs()).toBe(200);
  });
});
