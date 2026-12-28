import { act, fireEvent, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Ground, IconDesign } from '../../design/icon-design';
import { BELL, designOf } from '../../design/icon-design.fixture';
import { drag, measured, openStudio, pause, press, slide } from '../studio-page.fixture';

beforeAll(measured);

const LINEAR: Ground = {
  kind: 'linear',
  stops: [
    { ink: '#FF0000', at: 0 },
    { ink: '#0000FF', at: 1 },
  ],
  angle: 90,
};

const opened = (changed: Partial<IconDesign> = {}) =>
  openStudio({ design: designOf({ ground: LINEAR, glyph: BELL, ...changed }) });

const choose = async (name: string) => {
  await act(async () => fireEvent.click(screen.getByRole('radio', { name })));
};

const areas = () => {
  const field = screen.getByRole('textbox', { name: /^Background, written/ });
  const popup = [...document.querySelectorAll('div')].findLast(
    (box) => box.children.length >= 3 && box.lastElementChild?.contains(field),
  );
  const [area, hues] = popup?.children ?? [];
  if (!area || !hues) {
    throw new Error('the picker lost a part');
  }
  return { area, hues };
};

describe('the background', () => {
  it('turns a white glyph dark on a pale one, and leaves another ink alone', async () => {
    const { design } = await opened();
    await press('paper');
    const followed = await design();

    await press('White');
    await press('crimson');
    await press('Icon colour: #FFFFFF');
    fireEvent.change(screen.getByRole('textbox', { name: /^Icon colour/ }), {
      target: { value: '#ffd700' },
    });
    await press('paper');

    expect(followed?.ink).toBe('#18181B');
    expect(await design()).toMatchObject({ ground: { kind: 'plain' }, ink: '#FFD700' });
  });

  it('keeps its colours from one kind to another', async () => {
    const { design } = await opened();

    await choose('Radial');
    const radial = await design();
    await choose('Plain');

    expect(radial?.ground).toMatchObject({ kind: 'radial', stops: LINEAR.stops, x: 0.5 });
    expect((await design())?.ground).toEqual({ kind: 'plain', ink: '#FF0000' });
  });

  it('turns, and moves from its centre', async () => {
    const { design } = await opened();

    slide('Angle', 'ArrowRight');
    const turned = await design();
    await choose('Radial');
    slide('Centre, across', 'ArrowRight');
    slide('Centre, down', 'ArrowLeft');
    slide('Reach', 'End');

    expect(turned?.ground).toMatchObject({ angle: 91 });
    expect((await design())?.ground).toMatchObject({ x: 0.51, y: 0.49, reach: 1.5 });
  });

  it('takes one more colour, places it and lets it go', async () => {
    const { design } = await opened();

    await press('Add a colour');
    slide('Where each colour stands, 2 of 3', 'ArrowRight');
    const three = await design();
    await press('Colour 1: #FF0000');
    await press('Remove this colour');

    expect(three?.ground).toMatchObject({
      stops: [{ at: 0 }, { ink: '#800080', at: 0.51 }, { at: 1 }],
    });
    expect((await design())?.ground).toMatchObject({
      stops: [
        { ink: '#800080', at: 0.51 },
        { ink: '#0000FF', at: 1 },
      ],
    });
  });

  it('keeps two colours at least and six at most', async () => {
    await opened();

    await press('Colour 1: #FF0000');
    const removable = screen.queryByRole('button', { name: 'Remove this colour' });
    await press('Add a colour');
    await press('Add a colour');
    await press('Add a colour');
    await press('Add a colour');

    expect(removable).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add a colour' })).toBeNull();
  });
});

describe('a colour', () => {
  it('is picked by its depth and light, then by its hue', async () => {
    const { design } = await opened({ ground: { kind: 'plain', ink: '#FF0000' } });
    await press('Background: #FF0000');
    await pause();

    drag(areas().area, [0, 148], { x: 148, y: 0 });
    const dark = await design();
    drag(areas().hues, [0, 0], { x: 148, y: 5 });

    expect(dark?.ground).toEqual({ kind: 'plain', ink: '#804040' });
    expect((await design())?.ground).toEqual({ kind: 'plain', ink: '#40807F' });
  });

  it('stays while what is typed is not one yet, and shows again when left', async () => {
    const { design } = await opened({ ground: { kind: 'plain', ink: '#FF0000' } });
    await press('Background: #FF0000');
    const field = screen.getByRole('textbox', { name: /^Background, written/ });

    fireEvent.change(field, { target: { value: '#3f5' } });
    fireEvent.change(field, { target: { value: '#3f5e' } });
    const typed = field.getAttribute('value');
    fireEvent.blur(field);

    expect(typed).toBe('#3f5e');
    expect(field.getAttribute('value')).toBe('#33FF55');
    expect((await design())?.ground).toEqual({ kind: 'plain', ink: '#33FF55' });
  });
});

describe('the glyph', () => {
  it('is sized, tilted, thickened and coloured', async () => {
    const { design } = await opened({ size: 0.5 });

    slide('Size', 'ArrowRight');
    slide('Tilt', 'ArrowLeft');
    slide('Line width', 'ArrowRight');
    await press('Black');

    expect(await design()).toMatchObject({
      size: 0.51,
      turn: -1,
      ink: '#18181B',
      glyph: { body: expect.stringContaining('stroke-width="2.25"') },
    });
  });

  it('goes back to the centre', async () => {
    const { design } = await opened({ x: 20, y: -30 });

    await press('Centre it');

    expect(await design()).toMatchObject({ x: 0, y: 0 });
    expect(screen.getByRole('button', { name: 'Centre it' })).toHaveProperty('disabled', true);
  });

  it('has no line width when it is made of letters', async () => {
    await opened({ glyph: { kind: 'letters', text: 'K', weight: '700' } });

    expect(screen.queryByRole('slider', { name: 'Line width' })).toBeNull();
  });
});

it('finishes the icon with shadow, light and grain', async () => {
  const { design } = await opened({ shadow: 0.35, gloss: 0.2, grain: 0 });
  const without = screen.queryByRole('slider', { name: 'Grain size' });

  slide('Shadow', 'ArrowRight');
  slide('Light', 'ArrowLeft');
  slide('Grain', 'End');
  slide('Grain size', 'ArrowRight');

  expect(without).toBeNull();
  expect(await design()).toMatchObject({ shadow: 0.36, gloss: 0.19, grain: 1, grainSize: 1.1 });
});
