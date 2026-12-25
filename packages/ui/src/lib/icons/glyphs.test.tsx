// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Icon } from '#ui/components/atoms/icon';
import {
  createGlyphSet,
  exportName,
  FALLBACK,
  glyphFor,
  hasGlyph,
  type IconName,
  iconNames,
  RAW,
  slugOf,
} from './glyphs';

afterEach(cleanup);

// `tsc` checks these: `IconName` comes from the package's export names by a copy of `slugOf` in
// types.

type Assert<T extends true> = T;
type Has<N extends string> = N extends IconName ? true : false;

/** Exported as one tuple so the aliases count as used under `noUnusedLocals`. */
export type IconSlugChecks = [
  Assert<string extends IconName ? false : true>,
  Assert<Has<'wave-sine'>>,
  Assert<Has<'player-play-filled'>>,
  Assert<Has<'volume-2'>>,
  Assert<Has<'badge-4k'>>,
  Assert<Has<'airplay'>>,
  Assert<Has<'chevron-rihgt'> extends false ? true : false>,
];

describe('name translation', () => {
  it('turns a design name into Tabler’s export name and back', () => {
    expect(exportName('wave-sine')).toBe('IconWaveSine');
    expect(exportName('player-play-filled')).toBe('IconPlayerPlayFilled');
    expect(exportName('x')).toBe('IconX');
    expect(slugOf('IconPlayerPlayFilled')).toBe('player-play-filled');
    expect(slugOf('IconVolume2')).toBe('volume-2');
    for (const name of ['chevron-right', 'badge-4k', 'rotate-clockwise-2', 'eye-off']) {
      expect(slugOf(exportName(name)), name).toBe(name);
    }
  });
});

describe('the icon set', () => {
  it('resolves any Tabler name without it being registered anywhere', () => {
    for (const name of ['wave-sine', 'ghost', 'rocket', 'coffee', 'brand-github'] as const) {
      expect(hasGlyph(name), name).toBe(true);
      const { container, unmount } = render(<Icon name={name} />);
      expect(container.querySelector('svg'), name).toBeTruthy();
      unmount();
    }
  });

  it('draws a mark Tabler lacks by name, with the size and weight it is given', () => {
    const { container } = render(<Icon name="airplay" size={32} thickness={1.5} />);

    const svg = container.querySelector('svg');

    expect(hasGlyph('airplay')).toBe(true);
    expect(glyphFor('airplay')).not.toBe(FALLBACK);
    expect(svg?.getAttribute('width')).toBe('32');
    expect(svg?.getAttribute('stroke-width')).toBe('1.5');
  });

  it('falls back instead of throwing on a name that does not exist', () => {
    const fromData: string = 'not-a-real-icon';
    expect(hasGlyph(fromData)).toBe(false);
    expect(glyphFor(fromData)).toBe(FALLBACK);
    const name = hasGlyph(fromData) ? fromData : 'help-circle';
    const { container } = render(<Icon name={name} />);
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('lists the whole set for the gallery, kebab-cased', () => {
    const names = iconNames();
    expect(names.length).toBeGreaterThan(4000);
    expect(names).toContain('player-play-filled');
    expect(names.every((name) => name === name.toLowerCase())).toBe(true);
    expect([...names].sort()).toEqual(names);
  });

  it('passes the size and the outline weight through to the glyph', () => {
    const { container } = render(<Icon name="check" size={40} thickness={1.5} />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('width')).toBe('40');
    expect(svg?.getAttribute('stroke-width')).toBe('1.5');
  });

  it('takes the glyphs a workbench fetched, past the ones the build kept', () => {
    const named = 'lantern-of-the-workbench';
    const before = iconNames().length;
    expect(hasGlyph(named)).toBe(false);
    expect(glyphFor(named)).toBe(FALLBACK);

    const expanded = createGlyphSet({ ...RAW, IconLanternOfTheWorkbench: () => null });

    expect(expanded.hasGlyph(named)).toBe(true);
    expect(hasGlyph(named)).toBe(false);
    expect(expanded.glyphFor(named)).not.toBe(FALLBACK);
    expect(expanded.iconNames()).toHaveLength(before + 1);
  });
});
