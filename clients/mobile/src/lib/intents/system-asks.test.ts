import type { AppIntentInvocation } from 'expo-app-intents';
import { describe, expect, it, vi } from 'vitest';
import { answerAsks, CLEAR_WATCHED, handledInvocations } from './system-asks';

const invocation = (name: string, createdAt: number, id?: string): AppIntentInvocation => ({
  id: `inv-${createdAt}`,
  name,
  params: id === undefined ? {} : { id },
  createdAt,
});

function handlers() {
  return {
    forget: vi.fn(async () => undefined),
    title: vi.fn(async () => undefined),
    clearWatched: vi.fn(),
  };
}

describe('handledInvocations', () => {
  it('keeps the title and clear asks and leaves the others queued', () => {
    const pending = [
      invocation('somethingElse', 1),
      invocation(CLEAR_WATCHED, 2),
      invocation('openTitle', 3, 'movie:m1'),
    ];

    expect(handledInvocations(pending).map(({ name }) => name)).toEqual([
      'openTitle',
      CLEAR_WATCHED,
    ]);
  });
});

describe('answerAsks', () => {
  it('forgets every handled ask and answers the newest title ask', async () => {
    const app = handlers();
    const pending = [invocation(CLEAR_WATCHED, 1), invocation('playTitle', 2, 'movie:m1')];

    await answerAsks(pending, app);

    expect(app.forget.mock.calls).toEqual([['inv-2'], ['inv-1']]);
    expect(app.title).toHaveBeenCalledWith({ play: true, target: { type: 'movie', id: 'm1' } });
    expect(app.clearWatched).not.toHaveBeenCalled();
  });

  it('opens the clean-up when it is the newest ask', async () => {
    const app = handlers();
    const pending = [invocation('openTitle', 1, 'show:s1'), invocation(CLEAR_WATCHED, 2)];

    await answerAsks(pending, app);

    expect(app.clearWatched).toHaveBeenCalledOnce();
    expect(app.title).not.toHaveBeenCalled();
  });

  it('does nothing when no ask is for this app', async () => {
    const app = handlers();

    await answerAsks([invocation('somethingElse', 1)], app);

    expect(app.forget).not.toHaveBeenCalled();
    expect(app.title).not.toHaveBeenCalled();
    expect(app.clearWatched).not.toHaveBeenCalled();
  });
});
