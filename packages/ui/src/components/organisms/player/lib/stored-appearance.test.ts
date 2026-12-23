import { describe, expect, it } from 'vitest';
import { migrateAppearance } from './stored-appearance';
import { DEFAULT_SUB_APPEARANCE, type SubtitleAppearance } from './subtitle-appearance';

const base = (over: Partial<SubtitleAppearance> = {}): SubtitleAppearance => ({
  ...DEFAULT_SUB_APPEARANCE,
  ...over,
});

// A viewer who set their captions before the renderer took on CEA-708 has a
// stored value naming options that no longer exist.
describe('migrateAppearance', () => {
  it('renames outline to uniform', () => {
    expect(migrateAppearance({ edge: 'outline' }).edge).toBe('uniform');
  });

  it('turns the old box edge into a real background layer, keeping its opacity', () => {
    const m = migrateAppearance({ edge: 'box', bgOpacity: 60 });
    expect(m.edge).toBe('none');
    expect(m.bgColor).toBe('#000000');
    expect(m.bgOpacity).toBe(60);
  });

  it('keeps the shipped 75% when a box stored no opacity of its own', () => {
    expect(migrateAppearance({ edge: 'box' }).bgOpacity).toBe(75);
  });

  it('does not invent a background for anyone who never had one', () => {
    expect(migrateAppearance({ edge: 'shadow', bgOpacity: 75 }).bgOpacity).toBe(0);
  });

  it('maps the three old font names onto CEA-708 styles', () => {
    expect(migrateAppearance({ font: 'sans' }).font).toBe('propSans');
    expect(migrateAppearance({ font: 'serif' }).font).toBe('propSerif');
    expect(migrateAppearance({ font: 'mono' }).font).toBe('monoSans');
  });

  // A colour outside SUB_COLORS cannot be re-selected: the swatch row highlights
  // nothing and one ◀▶ press jumps to whichever end `indexOf` -1 rounds to.
  it('maps the retired brand palette onto its CEA-708 neighbours', () => {
    expect(migrateAppearance({ color: '#F5E050' }).color).toBe('#FFFF00');
    expect(migrateAppearance({ color: '#6FA8FF' }).color).toBe('#00FFFF');
    expect(migrateAppearance({ color: '#F58CC0' }).color).toBe('#FF00FF');
    expect(migrateAppearance({ color: '#FFFFFF' }).color).toBe('#FFFFFF');
  });

  it('refuses a colour no build can select, including a non-string', () => {
    expect(migrateAppearance({ color: '#123456' }).color).toBe(DEFAULT_SUB_APPEARANCE.color);
    expect(migrateAppearance({ windowColor: 7 }).windowColor).toBe(
      DEFAULT_SUB_APPEARANCE.windowColor,
    );
  });

  it('falls back to the defaults for anything unrecognisable', () => {
    expect(migrateAppearance({ edge: 'wat', font: 'nope' })).toEqual(
      expect.objectContaining({ edge: 'shadow', font: 'default' }),
    );
    expect(migrateAppearance(null)).toEqual(DEFAULT_SUB_APPEARANCE);
    expect(migrateAppearance(undefined)).toEqual(DEFAULT_SUB_APPEARANCE);
  });

  it('passes a value already on the new model straight through', () => {
    const current = base({ edge: 'raised', font: 'cursive', bgColor: '#FF0000', bgOpacity: 30 });
    expect(migrateAppearance(current)).toEqual(current);
  });
});

describe('damaged subtitle preferences', () => {
  it('keeps valid choices while rejecting invalid fields and unrelated keys', () => {
    expect(
      migrateAppearance({
        size: 'lg',
        edge: 'outline',
        opacity: NaN,
        font: 'x'.repeat(33),
        injected: true,
      }),
    ).toEqual({
      ...DEFAULT_SUB_APPEARANCE,
      size: 'lg',
      edge: 'uniform',
    });
  });

  it.each([[], 42, 'not a preference'])('defaults a non-object preference: %j', (value) => {
    expect(migrateAppearance(value)).toEqual(DEFAULT_SUB_APPEARANCE);
  });

  it('clamps valid numeric opacities and refuses non-finite ones', () => {
    expect(migrateAppearance({ opacity: -10, windowOpacity: 1000 })).toMatchObject({
      opacity: 20,
      windowOpacity: 100,
    });
    expect(
      migrateAppearance({ bgColor: '#FF0000', bgOpacity: Infinity, windowOpacity: NaN }),
    ).toMatchObject({ bgOpacity: 0, windowOpacity: 0 });
  });
});
