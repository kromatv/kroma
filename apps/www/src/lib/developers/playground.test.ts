import { describe, expect, it } from 'vitest';
import { type Move, MINUTES, type Playground, play, START } from './playground';

const after = (...moves: Move[]): Playground => moves.reduce(play, START);

describe('play', () => {
  it('keeps the film on screen once, however often it is asked', () => {
    const { kept, last, asked } = after({ type: 'keep' }, { type: 'keep' });

    expect(kept).toEqual([...START.kept, 'cosmos-laundromat']);
    expect(last).toEqual({ method: 'POST', path: '/keep' });
    expect(asked).toBe(2);
  });

  it('asks for the list when the page opens, and for one film to go when it is removed', () => {
    expect(after({ type: 'open', view: 'page' }).last).toEqual({ method: 'GET', path: '/kept' });

    const { kept, last } = after({ type: 'remove', film: 'sintel' });

    expect(kept).toEqual(['spring']);
    expect(last).toEqual({ method: 'DELETE', path: '/kept/sintel' });
  });

  it('forgets the last call on a view that asks for nothing', () => {
    const { view, last } = after({ type: 'keep' }, { type: 'open', view: 'settings' });

    expect(view).toBe('settings');
    expect(last).toBeUndefined();
  });

  it('picks one of the kept films, and another one the next time', () => {
    const first = after({ type: 'pick' });
    const second = play(first, { type: 'pick' });

    expect(first).toMatchObject({ view: 'notice', picked: { film: 'sintel', among: 2 } });
    expect(second.picked?.film).toBe('spring');
  });

  it('picks nothing when no film is kept', () => {
    const { view, picked, last } = after(
      { type: 'remove', film: 'sintel' },
      { type: 'remove', film: 'spring' },
      { type: 'pick' },
    );

    expect(picked).toBeUndefined();
    expect(view).toBe('menu');
    expect(last?.path).toBe('/pick');
  });

  it('shows another film, and holds the minutes within what the module allows', () => {
    expect(after({ type: 'look', film: 'charge' }).film).toBe('charge');
    expect(after({ type: 'allow', minutes: 1 }).minutes).toBe(MINUTES.least);
    expect(after({ type: 'allow', minutes: 500 }).minutes).toBe(MINUTES.most);
    expect(after({ type: 'allow', minutes: 15 }).minutes).toBe(15);
  });
});
