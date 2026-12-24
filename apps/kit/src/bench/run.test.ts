import { describe, expect, it, vi } from 'vitest';
import { type Bench, type Draw, median, runBench } from './run';
import type { Scene } from './scenes';

const scene = (id: string): Scene => ({ id, render: () => null });

const yardstick = vi.hoisted(() => ({ took: 2 }));

vi.mock('./yardstick', () => ({
  Yardstick: class {
    fastest = 1;
    now = () => yardstick.took;
    warmUp = () => this;
  },
}));

function benchTaking(cost: (draw: Draw) => number) {
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const drawn: Draw[] = [];
  const bench: Bench = {
    draw: (draw) => {
      drawn.push(draw);
      draw.begin();
      now += cost(draw);
      draw.settle();
    },
    layOut: () => {
      now += 1;
    },
  };
  return { bench, drawn };
}

describe('runBench', () => {
  it('counts what one copy costs to appear and to render again, in yardsticks', async () => {
    const { bench } = benchTaking(({ copies, turn }) => copies * (turn === 0 ? 6 : 3) - 1);

    const report = await runBench(bench, [scene('card')]);

    expect(report).toEqual({
      yardstick: 1,
      scenes: [{ id: 'card', mount: 3, update: 1.5 }],
      failed: {},
    });
  });

  it('draws the same number of copies of every scene', async () => {
    const { bench, drawn } = benchTaking(({ scene: { id } }) => (id === 'text' ? 0 : 50));

    await runBench(bench, [scene('text'), scene('card')]);

    const most = (id: string) =>
      Math.max(...drawn.filter((draw) => draw.scene.id === id).map(({ copies }) => copies));
    expect(most('text')).toBe(4);
    expect(most('card')).toBe(4);
  });

  it('takes a scene off the page before the next one', async () => {
    const { bench, drawn } = benchTaking(() => 10);

    await runBench(bench, [scene('card'), scene('row')]);

    const first = drawn.findIndex((draw) => draw.scene.id === 'row');
    expect(drawn[first - 1]?.scene.render()).toBeNull();
    expect(drawn.at(-1)?.scene.id).toBe('');
  });

  it('names a scene that throws, and measures the others', async () => {
    const { bench } = benchTaking(() => 10);
    const draws: Bench = {
      ...bench,
      draw: (draw) =>
        draw.scene.id === 'broken' ? draw.fail(new Error('no player')) : bench.draw(draw),
    };

    const report = await runBench(draws, [scene('broken'), scene('card')]);

    expect(report.failed).toEqual({ broken: 'no player' });
    expect(report.scenes.map(({ id }) => id)).toEqual(['card']);
  });

  it('says what was thrown when it is no error', async () => {
    const { bench } = benchTaking(() => 10);

    const report = await runBench(
      { ...bench, draw: (draw) => (draw.scene.id ? draw.fail('stopped') : bench.draw(draw)) },
      [scene('a')],
    );

    expect(report.failed).toEqual({ a: 'stopped' });
  });
});

describe('median', () => {
  it('is the middle value, whatever the order', () => {
    expect(median([9, 1, 5])).toBe(5);
  });

  it('is nothing for no value', () => {
    expect(median([])).toBe(0);
  });
});
