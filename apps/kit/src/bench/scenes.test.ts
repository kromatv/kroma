import { describe, expect, it } from 'vitest';
import { scenesOf } from './scenes';

const story = (id: string) => ({
  id,
  args: { label: 'Play' },
  render: (args: Readonly<Record<string, unknown>>) => `${id} ${String(args.label)}`,
});

const stories = [story('button'), story('icon-button'), story('card')];

describe('scenesOf', () => {
  it('draws each story as its page opens it', () => {
    const scenes = scenesOf(stories, '');

    expect(scenes.map((scene) => scene.render())).toEqual([
      'button Play',
      'icon-button Play',
      'card Play',
    ]);
  });

  it('keeps the stories whose id holds one of the words', () => {
    const scenes = scenesOf(stories, 'BUTTON,');

    expect(scenes.map(({ id }) => id)).toEqual(['button', 'icon-button']);
  });
});
