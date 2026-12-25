// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { StyleSheet } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { styles, sv, useStyles } from '#ui/core';
import { KitProvider } from '#ui/configure';
import { Box } from '#ui/components/atoms/box';
import { changedBeside, keepStyle, moduleAt } from './client';

function repaint() {
  act(() => {
    vi.runAllTimers();
  });
}

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('a style kept across a save', () => {
  it('repaints the component that holds it, on the element it already has', () => {
    const hot = { data: {} };
    const s = keepStyle(hot, 's', styles({ row: { p: 4 } }));
    const Row = () => <Box testID="row" style={useStyles(s).row} />;
    render(<Row />, { wrapper: KitProvider });
    const row = screen.getByTestId('row');
    const before = row.className;

    const saved = keepStyle(hot, 's', styles({ row: { p: 12 } }));
    repaint();

    expect(saved).toBe(s);
    expect(screen.getByTestId('row')).toBe(row);
    expect(row.className).not.toBe(before);
  });

  it('gives a recipe its new variants, and a set its new names', () => {
    const hot = { data: {} };
    const chip = keepStyle(hot, 'chip', sv({ base: { p: 4 } }));
    const s = keepStyle(hot, 's', styles({ row: { p: 4 } }));

    keepStyle(hot, 'chip', sv({ base: { p: 12 } }));
    keepStyle(hot, 's', styles({ row: { p: 4 }, title: { opacity: 0.5 } }));

    expect(StyleSheet.flatten(chip().root)).toMatchObject({ paddingTop: 12 });
    expect(Object.keys(s)).toEqual(['row', 'title']);
    expect('title' in s).toBe(true);
    expect({ ...s }).toHaveProperty('title');
  });

  it('starts over when the name now stands for the other kind', () => {
    const hot = { data: {} };
    const set = keepStyle(hot, 'look', styles({ row: {} }));

    expect(keepStyle(hot, 'look', sv({ base: {} }))).not.toBe(set);
  });

  it('is the one the module made, where nothing can be saved', () => {
    const made = styles({ row: {} });

    expect(keepStyle(undefined, 's', made)).toBe(made);
  });
});

describe('what else a saved module changed', () => {
  it('is nothing when only its styles did', () => {
    const s = styles({ row: {} });

    expect(changedBeside({ s, GAP: 9 }, { s, GAP: 9 })).toBeNull();
  });

  it.each([
    { what: 'a value', before: { GAP: 9 }, after: { GAP: 10 } },
    { what: 'a new export', before: {}, after: { GAP: 10 } },
    { what: 'an export gone', before: { GAP: 9 }, after: {} },
  ])('is $what', ({ before, after }) => {
    expect(changedBeside(before, after)).toBe('"GAP" is not a style and changed');
  });

  it('is unknown for a module with a mistake in it', () => {
    expect(changedBeside({}, undefined)).toBe('the module did not load');
  });

  it('is read from the module the page holds', async () => {
    const held = await moduleAt('data:text/javascript,export const GAP = 9;');

    expect(held.GAP).toBe(9);
  });
});
