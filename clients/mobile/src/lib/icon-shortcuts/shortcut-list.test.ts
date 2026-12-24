import { ContinueItem, type MediaItem } from '@kromatv/client/media';
import { createTranslator } from '@kromatv/core';
import { describe, expect, it, vi } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import { answerShortcut, shortcutList } from './shortcut-list';

const MINUTE = 60_000;
const en = createTranslator('en');

const left = (item: MediaItem, minutes: number): ContinueItem =>
  ContinueItem.parse({
    item,
    positionMs: minutes * MINUTE,
    durationMs: 100 * MINUTE,
    updatedAt: '2026-12-24T10:00:00Z',
  });

const episode: MediaItem = { ...episodeOf('s1'), showTitle: 'The Bear' };

describe('shortcutList', () => {
  it('leads with the newest title to go on with, then the pages', () => {
    const shortcuts = shortcutList([left(movie([]), 40), left(episode, 10)], en);

    expect(shortcuts.map(({ id, title, subtitle }) => [id, title, subtitle])).toEqual([
      ['resume', 'Resume', 'Heat'],
      ['search', 'Search', null],
      ['mylist', 'My list', null],
      ['downloads', 'Downloads', null],
    ]);
    expect(shortcuts[0]?.target).toBe('play:i1');
  });

  it('names an episode by its number and its show', () => {
    const [resume] = shortcutList([left(episode, 10)], en);

    expect(resume).toMatchObject({ title: 'Resume S2E1', subtitle: 'The Bear' });
  });

  it('plays the next episode of a show rather than resuming it', () => {
    const [next] = shortcutList([left(episode, 0)], en);

    expect(next).toMatchObject({ title: 'Play S2E1', subtitle: 'The Bear' });
  });

  it('offers the pages alone when nothing was started', () => {
    const shortcuts = shortcutList([], en);

    expect(shortcuts.map(({ id }) => id)).toEqual(['search', 'mylist', 'downloads']);
  });
});

describe('answerShortcut', () => {
  const answers = () => ({ play: vi.fn(), open: vi.fn() });

  it('plays the title the shortcut names', () => {
    const app = answers();

    answerShortcut('play:ep:1', app);

    expect(app.play).toHaveBeenCalledExactlyOnceWith('ep:1');
    expect(app.open).not.toHaveBeenCalled();
  });

  it('opens the page the shortcut names', () => {
    const app = answers();

    answerShortcut('mylist', app);

    expect(app.open).toHaveBeenCalledExactlyOnceWith('mylist');
  });

  it('answers nothing to a shortcut this version does not know', () => {
    const app = answers();

    answerShortcut('radio', app);

    expect(app.play).not.toHaveBeenCalled();
    expect(app.open).not.toHaveBeenCalled();
  });
});
