// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SheetHandle } from '#mobile/components/ui';

vi.mock(
  '@gorhom/bottom-sheet',
  async () => (await import('#mobile/components/ui/drawer.fixture')).drawerStub,
);
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('#mobile/lib/i18n', async () => {
  const { createTranslator } = await import('@kromatv/core');
  const t = createTranslator('fr');
  return { useT: () => t, useI18n: () => ({ locale: 'fr' }) };
});

const { LangPickerSheet } = await import('./lang-picker-sheet.component');
const { scrolledTo } = await import('#mobile/components/ui/drawer.fixture');

interface Asked {
  value?: string | null;
  offerOff?: boolean;
}

function presented(asked: Asked = {}) {
  const sheet = createRef<SheetHandle>();
  const onPick = vi.fn();
  render(<LangPickerSheet ref={sheet} title="Langue audio" onPick={onPick} {...asked} />);
  act(() => sheet.current?.present());
  return { sheet, onPick };
}

const rows = () => within(screen.getByRole('list')).queryAllByRole('button');
const names = () => rows().map((row) => row.textContent);
const chosen = () =>
  rows()
    .filter((row) => row.querySelector('svg'))
    .map((row) => row.textContent);
const search = () => screen.getByPlaceholderText('Rechercher une langue');
const type = (text: string) => fireEvent.change(search(), { target: { value: text } });

afterEach(() => {
  cleanup();
  scrolledTo.length = 0;
});

describe('the language picker', () => {
  it('offers no preference first, then every language with its code', () => {
    presented();

    expect(names()[0]).toBe('Aucune préférence');
    expect(names()).toContain('AllemandDE');
    expect(rows().length).toBeGreaterThan(100);
  });

  it('offers no subtitles at all only where it is asked to', () => {
    presented();
    const without = names();
    cleanup();

    presented({ offerOff: true });

    expect(without).not.toContain('Désactivés');
    expect(names().slice(0, 2)).toEqual(['Aucune préférence', 'Désactivés']);
  });

  it.each([
    ['no preference', null, 'Aucune préférence'],
    ['an unset one', undefined, 'Aucune préférence'],
    ['subtitles off', 'off', 'Désactivés'],
    ['a language', 'de', 'Allemand'],
    ['the variant of one, not the language itself', 'fr-CA', 'Français (Canada)'],
  ])('ticks %s, and that alone', (_what, value, name) => {
    presented({ value, offerOff: true });

    expect(chosen()).toEqual([name]);
  });

  it('hands back the code of the row pressed', () => {
    const { onPick } = presented();

    fireEvent.click(screen.getByText('Allemand'));

    expect(onPick).toHaveBeenCalledExactlyOnceWith('de');
  });

  it('hands back nothing for no preference', () => {
    const { onPick } = presented({ value: 'de' });

    fireEvent.click(screen.getByText('Aucune préférence'));

    expect(onPick).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('opens on the language chosen, however far down the list', () => {
    presented({ value: 'de' });

    expect(scrolledTo).toEqual([names().indexOf('Allemand')]);
  });

  it('opens at the top while the first row is the one chosen', () => {
    presented();

    expect(scrolledTo).toEqual([]);
  });
});

describe('searching the languages', () => {
  it('finds a language whatever its case and its accents', () => {
    presented();

    type(' FRANCAIS ');

    expect(names()).toContain('Français (Canada)FR-CA');
    expect(names()).not.toContain('Aucune préférence');
  });

  it('finds a language by its code', () => {
    presented();

    type('fr-ca');

    expect(names()).toEqual(['Français (Canada)FR-CA']);
  });

  it('goes back to the top of the list with each letter', () => {
    presented();

    type('a');
    type('al');

    expect(scrolledTo).toEqual([0, 0]);
  });

  it('says when nothing matches', () => {
    presented();

    type('klingon');

    expect(rows()).toHaveLength(0);
    expect(screen.getByText('Aucun résultat')).toBeTruthy();
  });

  it('is emptied by its clear button, which is there only with something typed', () => {
    presented();
    const before = screen.queryByLabelText('Effacer');
    type('klingon');

    fireEvent.click(screen.getByLabelText('Effacer'));

    expect(before).toBeNull();
    expect(search().getAttribute('value')).toBe('');
    expect(rows().length).toBeGreaterThan(100);
    expect(scrolledTo).toEqual([0, 0]);
  });

  it('starts over the next time the sheet opens', () => {
    const { sheet } = presented();
    type('allemand');

    act(() => sheet.current?.dismiss());
    act(() => sheet.current?.present());

    expect(rows().length).toBeGreaterThan(100);
  });
});
