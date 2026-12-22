import { describe, expect, it } from 'vitest';
import { daysChart, meter } from './chart';

const drawn = async (svg: ReturnType<typeof meter>) => (await svg).toString();

const attributesOf = (svg: string, name: string) =>
  Array.from(svg.matchAll(new RegExp(` ${name}="([^"]*)"`, 'g')), ([, value]) => value);

describe('the chart of the last days', () => {
  it('stands each day on the floor, side by side, the busiest one full height', async () => {
    const svg = await drawn(daysChart([0, 50, 100], 'Traffic'));

    expect(svg).toContain('viewBox="0 0 15 28"');
    expect(attributesOf(svg, 'width')).toEqual(['15', '4', '4', '4']);
    expect(attributesOf(svg, 'x')).toEqual(['0', '5', '10']);
    expect(attributesOf(svg, 'y')).toEqual(['27', '14', '0']);
    expect(attributesOf(svg, 'height')).toEqual(['28', '1', '14', '28']);
  });

  it('tells a day with a little traffic from a quiet one', async () => {
    const svg = await drawn(daysChart([1, 0, 1_000_000], 'Traffic'));

    expect(attributesOf(svg, 'height').slice(1)).toEqual(['2', '1', '28']);
  });

  it('draws a month with no traffic at all', async () => {
    expect(attributesOf(await drawn(daysChart([0, 0], 'Traffic')), 'y')).toEqual(['27', '27']);
  });
});

describe('the meter of a plan', () => {
  it.each([
    [0, '0'],
    [25, '25'],
    [100, '100'],
    [180, '100'],
  ])('with %i of 100 used is %s wide', async (used, width) => {
    expect(attributesOf(await drawn(meter(used, 100)), 'width')).toEqual(['100', width]);
  });
});
