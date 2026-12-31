import { expect, it } from 'vitest';
import { SameWays } from './same-ways';

class Ways extends SameWays {
  readonly done: string[] = [];

  async choose(name: RegExp): Promise<void> {
    this.done.push(`choose ${name.source}`);
  }

  async see(words: RegExp): Promise<string> {
    this.done.push(`see ${words.source}`);
    return '';
  }

  async control(name: RegExp): Promise<void> {
    this.done.push(`control ${name.source}`);
  }

  async back(): Promise<void> {
    this.done.push('back');
  }
}

it('changes season, keeps a title and chooses a track', async () => {
  const ways = new Ways();

  await ways.season(2);
  await ways.keep();
  await ways.track('sound', /French/);

  expect(ways.done).toEqual([
    String.raw`choose ^Season 2\b`,
    'choose ^Add to my list$',
    'see ^(In|Remove from) my list$',
    'control ^Audio tracks?$',
    'choose French',
    'back',
  ]);
});
