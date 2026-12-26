import { ItemId, ProgressEntry } from '@kromatv/client/media';
import type { AppIntentInvocation } from 'expo-app-intents';
import { describe, expect, it, vi } from 'vitest';
import { episodeOf } from '#mobile/lib/downloads/media-item.fixture';
import { type AskAnswers, answerAsk, latestAsk, titleInvocations } from './title-ask';

const invocation = (name: string, id: unknown, createdAt: number): AppIntentInvocation => ({
  id: `inv-${createdAt}`,
  name,
  params: { id },
  createdAt,
});

function answers(playback: Partial<AskAnswers['playback']> = {}) {
  return {
    playback: {
      upNext: vi.fn(async () => null),
      itemProgress: vi.fn(async () => null),
      ...playback,
    },
    open: vi.fn(),
    play: vi.fn(async () => undefined),
  };
}

describe('latestAsk', () => {
  it('answers the newest ask and drops the older ones', () => {
    const pending = [
      invocation('playTitle', 'movie:m1', 2),
      invocation('openTitle', 'show:s1', 1),
      invocation('openTitle', 'show:s2', 3),
    ];

    expect(latestAsk(pending)).toEqual({ play: false, target: { type: 'show', id: 's2' } });
  });

  it('passes over an ask it cannot read', () => {
    const pending = [invocation('playTitle', 'movie:m1', 1), invocation('openTitle', 42, 2)];

    expect(latestAsk(pending)).toEqual({ play: true, target: { type: 'movie', id: 'm1' } });
    expect(latestAsk([invocation('openTitle', 'episode:e1', 1)])).toBeNull();
  });
});

describe('titleInvocations', () => {
  it('keeps the asks about a title and leaves the others queued', () => {
    const pending = [invocation('openTitle', 42, 1), invocation('somethingElse', 'x', 2)];

    expect(titleInvocations(pending).map(({ name }) => name)).toEqual(['openTitle']);
  });
});

describe('answerAsk', () => {
  it('opens the page when that is what was asked', async () => {
    const app = answers();

    await answerAsk({ play: false, target: { type: 'movie', id: 'm1' } }, app);

    expect(app.open).toHaveBeenCalledWith({ type: 'movie', id: 'm1' });
    expect(app.play).not.toHaveBeenCalled();
  });

  it('plays a film from where it was left', async () => {
    const progress = ProgressEntry.parse({
      itemId: 'm1',
      positionMs: 600_000,
      durationMs: 6_000_000,
      updatedAt: '2026-12-18T10:00:00Z',
      resumable: true,
    });
    const app = answers({ itemProgress: vi.fn(async () => progress) });

    await answerAsk({ play: true, target: { type: 'movie', id: 'm1' } }, app);

    expect(app.play).toHaveBeenCalledWith(ItemId.parse('m1'), 600_000);
  });

  it('plays the episode a show goes on with', async () => {
    const next = episodeOf('s1');
    const app = answers({ upNext: vi.fn(async () => ({ item: next, resume: false })) });

    await answerAsk({ play: true, target: { type: 'show', id: 's1' } }, app);

    expect(app.play).toHaveBeenCalledWith(next.id, 0);
  });

  it.each([
    ['the show has nothing next', () => Promise.resolve(null)],
    ['the server is out of reach', () => Promise.reject(new Error('offline'))],
  ])('opens the page when %s', async (_why, upNext) => {
    const app = answers({ upNext });

    await answerAsk({ play: true, target: { type: 'show', id: 's1' } }, app);

    expect(app.open).toHaveBeenCalledWith({ type: 'show', id: 's1' });
  });
});
