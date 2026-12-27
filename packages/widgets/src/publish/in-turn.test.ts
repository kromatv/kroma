import { describe, expect, it } from 'vitest';
import { inTurn } from './in-turn';

describe('jobs run in turn', () => {
  it('starts each once the one before it has ended', async () => {
    const run = inTurn();
    const said: string[] = [];
    const job = (name: string) => async () => {
      said.push(`${name} starts`);
      await Promise.resolve();
      said.push(`${name} ends`);
      return name;
    };

    const answers = await Promise.all([run(job('a')), run(job('b'))]);

    expect(answers).toEqual(['a', 'b']);
    expect(said).toEqual(['a starts', 'a ends', 'b starts', 'b ends']);
  });

  it('goes on after one that failed, which its own caller hears of', async () => {
    const run = inTurn();

    const failed = run(() => Promise.reject(new Error('refused')));
    const next = run(() => Promise.resolve('next'));

    await expect(failed).rejects.toThrow('refused');
    await expect(next).resolves.toBe('next');
  });
});
