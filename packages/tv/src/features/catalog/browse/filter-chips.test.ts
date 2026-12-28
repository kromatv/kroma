import { createTranslator } from '@kromatv/core';
import { describe, expect, it, vi } from 'vitest';
import { type FilterChoice, sortChoices } from '#tv/features/catalog/browse/filter-chips';

const t = createTranslator('en');

const labels = (choices: FilterChoice[]) => choices.map(({ label }) => label);
const active = (choices: FilterChoice[]) => labels(choices.filter((choice) => choice.active));

function press(choices: FilterChoice[], label: string) {
  choices.find((choice) => choice.label === label)?.onPress();
}

describe('the orders of a section', () => {
  it('are named, with the one picked active', () => {
    const choices = sortChoices(t, { sort: 'title', onSort: vi.fn() });

    expect(labels(choices)).toEqual(['Recently added', 'Release date', 'Title (A-Z)', 'Rating']);
    expect(active(choices)).toEqual(['Title (A-Z)']);
  });

  it('are picked by a press', () => {
    const onSort = vi.fn();

    press(sortChoices(t, { sort: 'added', onSort }), 'Title (A-Z)');

    expect(onSort).toHaveBeenCalledWith('title');
  });
});
