// @vitest-environment jsdom

import { windowWidth } from '@kromatv/ui/testing';
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { back, fill, measure, open, press, pressOn } from './module-stage.fixture';
import { NamingTokenModal } from './naming-tokens.component';

type Asked = Parameters<typeof NamingTokenModal.call>[0];

const FIELD = 'Folder of a film';

async function picker(asked: Partial<Asked> = {}) {
  const edits: string[] = [];
  await open(<NamingTokenModal />);
  await act(async () => {
    void NamingTokenModal.call({
      fieldKey: 'movieFolder',
      fieldLabel: FIELD,
      value: 'Film',
      onChange: (next) => edits.push(next),
      ...asked,
    });
  });
  measure();
  return edits;
}

function caretAt(start: number, end = start) {
  const field = screen.getByLabelText<HTMLInputElement>(FIELD);
  field.setSelectionRange(start, end);
  return field;
}

async function separate(by: string) {
  await pressOn(screen.getByRole('combobox'));
  await pressOn(screen.getByRole('option', { name: by }));
}

afterEach(() => {
  cleanup();
  windowWidth(0);
});

describe('the naming token picker', () => {
  it('names the field it edits and holds its pattern', async () => {
    await picker();

    expect(screen.getByText(`· ${FIELD}`)).toBeTruthy();
    expect(screen.getByDisplayValue('Film')).toBeTruthy();
  });

  it('offers a film pattern the tokens of a film', async () => {
    await picker({ fieldKey: 'movieFile' });

    expect(screen.getByLabelText('{Movie Title}')).toBeTruthy();
    expect(screen.getByLabelText('{Edition Tags}')).toBeTruthy();
    expect(screen.queryByLabelText('{Series Title}')).toBeNull();
  });

  it.each(['seriesFolder', 'seasonFolder', 'episodeFile'] as const)(
    'offers the %s pattern the tokens of a series',
    async (fieldKey) => {
      await picker({ fieldKey });

      expect(screen.getByLabelText('{Series Title}')).toBeTruthy();
      expect(screen.getByLabelText('{season:00}')).toBeTruthy();
      expect(screen.queryByLabelText('{Movie Title}')).toBeNull();
    },
  );

  it('puts a token where the caret stands and leaves the caret after it', async () => {
    const edits = await picker({ value: 'ab' });
    const field = caretAt(1);

    await press('{TmdbId}');
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));

    expect(edits).toEqual(['a{TmdbId}b']);
    expect(document.activeElement).toBe(field);
    expect(field.selectionStart).toBe('a{TmdbId}'.length);
    expect(field.selectionEnd).toBe('a{TmdbId}'.length);
  });

  it('puts a token in the place of the selected text', async () => {
    const edits = await picker({ value: 'abc' });
    caretAt(0, 2);

    await press('{TmdbId}');

    expect(edits).toEqual(['{TmdbId}c']);
  });

  it('adds the second token to what the first one made', async () => {
    const edits = await picker({ value: '' });

    await press('{ImdbId}');
    caretAt('{ImdbId}'.length);
    await press('{TmdbId}');

    expect(edits).toEqual(['{ImdbId}', '{ImdbId}{TmdbId}']);
  });

  it('replaces the whole pattern with a preset', async () => {
    const edits = await picker();

    await press('{Movie Title} ({Release Year}) {Quality Full}');

    expect(edits).toEqual(['{Movie Title} ({Release Year}) {Quality Full}']);
  });

  it('joins the presets and the examples with the chosen separator', async () => {
    const edits = await picker();

    await separate('naming.sepPeriod');
    await press('{Movie Title}.({Release Year}).{Quality Full}');

    expect(edits).toEqual(['{Movie Title}.({Release Year}).{Quality Full}']);
    expect(screen.getByText('Bluray-1080p.Proper')).toBeTruthy();
    expect(screen.queryByText('Bluray-1080p Proper')).toBeNull();
  });

  it('hands on what the person types', async () => {
    const edits = await picker();

    fill(FIELD, 'Film (2021)');

    expect(edits).toEqual(['Film (2021)']);
  });

  it.each([0, 1])('leaves by either of its close buttons', async (at) => {
    await picker();

    await pressOn(screen.getAllByLabelText('common.close')[at] ?? document.body);

    expect(screen.queryByLabelText(FIELD)).toBeNull();
  });

  it('leaves on Escape', async () => {
    await picker();

    await back();

    expect(screen.queryByLabelText(FIELD)).toBeNull();
  });
});
