// @vitest-environment jsdom
import { declared, windowWidth } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rules } from './rules.fixtures';
import { SizeTableView } from './size-table.component';
import { cellKey, draftOfSizes, type SizeTable } from './sizes-draft';
import { fill, onStage, press } from './stage.fixture';

const { sizes, qualities } = rules();

const LIMITS = {
  ...sizes,
  movie: [{ quality: 'bluray-2160p', min: 10, preferred: 60, max: 100 }] as const,
};

function openSizes(table: SizeTable, bad: string | null = null) {
  const onCell = vi.fn();
  const draft = draftOfSizes({ ...LIMITS, movie: [...LIMITS.movie] }, qualities);
  onStage(
    <SizeTableView table={table} qualities={qualities} draft={draft} bad={bad} onCell={onCell} />,
  );
  return onCell;
}

const cell = (name: string) => screen.getByLabelText(name);

const edge = (name: string) => {
  const well = cell(name).parentElement;
  return well && declared(well, 'border-top-color');
};

afterEach(() => windowWidth(0));

describe.each([
  ['wide', 1200],
  ['narrow', 0],
])('the size limits on a %s screen', (_, width) => {
  beforeEach(() => windowWidth(width));

  it('open on the best resolution and keep the others folded', () => {
    openSizes('movie');

    expect(cell('Blu-ray 2160p acq.sizeMax')).toHaveProperty('value', '100');
    expect(screen.queryByLabelText('WEB-DL 1080p acq.sizeMax')).toBeNull();
  });

  it('unfold a resolution, and the qualities that name none under their own heading', () => {
    openSizes('movie');

    press(screen.getByRole('button', { name: '1080p' }));
    press(screen.getByRole('button', { name: 'acq.sizesOther' }));

    expect(cell('WEB-DL 1080p acq.sizeMin')).toHaveProperty('value', '0');
    expect(cell('acq.qualityUnknown acq.sizeMin')).toHaveProperty('value', '0');
  });

  it('hand back the cell that was typed in', () => {
    const onCell = openSizes('movie');

    fill('Blu-ray 2160p acq.sizePreferred', '70');

    expect(onCell).toHaveBeenCalledWith(cellKey('movie', 'bluray-2160p', 'preferred'), '70');
  });

  it('mark only the cell that is wrong', () => {
    openSizes('movie', cellKey('movie', 'bluray-2160p', 'min'));

    expect(edge('Blu-ray 2160p acq.sizeMax')).toBe(edge('Blu-ray 2160p acq.sizePreferred'));
    expect(edge('Blu-ray 2160p acq.sizeMin')).not.toBe(edge('Blu-ray 2160p acq.sizeMax'));
  });

  it('say what the ceiling allows at the usual length of a film', () => {
    openSizes('movie');

    expect(screen.getByText(/acq\.sizeCeiling .*11\.7.*"minutes":"120"/)).toBeTruthy();
  });

  it('say nothing of a ceiling nobody set', () => {
    openSizes('episode');

    expect(screen.queryByText(/acq\.sizeCeiling/)).toBeNull();
  });
});

describe('the headings of the size limits', () => {
  it('name the columns on a wide screen only', () => {
    windowWidth(1200);
    openSizes('movie');

    expect(screen.getByRole('columnheader', { name: 'acq.colQuality' })).toBeTruthy();
  });

  it('give way to a label over each field on a narrow one', () => {
    openSizes('movie');

    expect(screen.queryByRole('columnheader', { name: 'acq.colQuality' })).toBeNull();
    expect(screen.getByText('Blu-ray 2160p acq.sizeMin')).toBeTruthy();
  });
});
