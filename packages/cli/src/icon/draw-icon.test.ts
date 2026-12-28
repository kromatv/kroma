import { FIRST_DESIGN, type IconDesign, type TablerIcons } from '@kromatv/icon-studio';
import { expect, it, vi } from 'vitest';
import { drawIcon, type GlyphSources } from './draw-icon';
import { iconRequest } from './icon-request';

const ICONS: TablerIcons = { outline: { bell: 'M3 3' }, filled: {}, words: {} };

const sources = (over: Partial<GlyphSources> = {}): GlyphSources => ({
  tabler: async () => ICONS,
  fetcher: async () => Response.json({ icons: { home: { body: '<path d="M1 1"/>' } } }),
  drawing: () => '<svg viewBox="0 0 8 8"><path d="M2 2"/></svg>',
  ...over,
});

const drawn = (typed: Record<string, string>, design: IconDesign = FIRST_DESIGN) =>
  drawIcon(design, iconRequest(typed), sources());

it('leaves the design as it was where nothing is asked', async () => {
  expect(await drawn({})).toEqual(FIRST_DESIGN);
});

it('puts a Tabler icon on it without the network', async () => {
  const fetcher = vi.fn();

  const { glyph } = await drawIcon(
    FIRST_DESIGN,
    iconRequest({ icon: 'bell', stroke: '1.5' }),
    sources({ fetcher }),
  );

  expect(glyph).toMatchObject({
    name: 'tabler:bell',
    body: expect.stringContaining('stroke-width="1.5"'),
  });
  expect(fetcher).not.toHaveBeenCalled();
});

it('fetches an icon of any other set', async () => {
  expect((await drawn({ icon: 'mdi:home' })).glyph).toMatchObject({ name: 'mdi:home' });
});

it.each(['nothing', 'mdi:nothing'])(
  'says how to look for an icon when %s is none',
  async (icon) => {
    await expect(drawn({ icon })).rejects.toThrow('kroma icon --search');
  },
);

it('draws letters, whose lines have no width to set', async () => {
  const { glyph } = await drawn({ letters: 'TV', stroke: '3' });

  expect(glyph).toEqual({ kind: 'letters', text: 'TV', weight: '700' });
});

it('refuses letters it has no outline for', async () => {
  await expect(drawn({ letters: 'été' })).rejects.toThrow('--letters takes one to three');
});

it('draws a file of the author', async () => {
  const drawing = vi.fn(() => '<svg viewBox="0 0 8 8"><path d="M2 2"/></svg>');

  const { glyph } = await drawIcon(
    FIRST_DESIGN,
    iconRequest({ drawing: 'art/logo.svg' }),
    sources({ drawing }),
  );

  expect(drawing).toHaveBeenCalledWith('art/logo.svg');
  expect(glyph).toMatchObject({ name: 'art/logo.svg', box: [0, 0, 8, 8] });
});

it.each([
  ['crimson', { kind: 'plain', ink: '#DC2626' }],
  ['#3f5efb', { kind: 'plain', ink: '#3F5EFB' }],
  [
    '#000000, #ffffff,#3F5EFB',
    {
      kind: 'linear',
      stops: [
        { ink: '#000000', at: 0 },
        { ink: '#FFFFFF', at: 0.5 },
        { ink: '#3F5EFB', at: 1 },
      ],
      angle: 45,
    },
  ],
])('paints the ground %s', async (ground, expected) => {
  expect((await drawn({ ground })).ground).toEqual(expected);
});

it('refuses a ground it does not know, naming those it does', async () => {
  await expect(drawn({ ground: 'plaid' })).rejects.toThrow('one of kroma, iris');
  await expect(drawn({ ground: '#12' })).rejects.toThrow('--ground takes a colour like #3F5EFB');
});

it('turns the glyph dark on a pale ground, unless its ink is named', async () => {
  const pale = await drawn({ ground: 'paper' });
  const named = await drawn({ ground: 'paper', ink: '#dc2626' });

  expect(pale.ink).toBe('#18181B');
  expect(named.ink).toBe('#DC2626');
});

it('refuses an ink that is not a colour', async () => {
  await expect(drawn({ ink: 'red' })).rejects.toThrow('--ink takes a colour');
});

it('turns the colours of a linear ground, and leaves a plain one', async () => {
  const linear = await drawn({ angle: '90' });
  const plain = await drawn({ angle: '90', ground: 'crimson' });

  expect(linear.ground).toMatchObject({ kind: 'linear', angle: 90 });
  expect(plain.ground).toEqual({ kind: 'plain', ink: '#DC2626' });
});

it('takes sizes and finishes in percent', async () => {
  const design = await drawn({ size: '80', turn: '-10', shadow: '0', gloss: '50', grain: '25' });

  const straight = await drawn({ turn: '0' }, design);

  expect(design).toMatchObject({ size: 0.8, turn: -10, shadow: 0, gloss: 0.5, grain: 0.25 });
  expect(straight.turn).toBe(0);
});
