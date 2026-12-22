// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConditionRow } from './condition-row.component';
import { CONDITION_TYPES, type Condition } from './rules-schemas';
import { onStage, openSelect, pick, pressButton, pressSegment } from './stage.fixture';

const NAME: Condition = { type: 'releaseTitle', pattern: 'VFF', negate: false, required: false };

function openRow(condition: Condition = NAME) {
  const onChange = vi.fn();
  const onRemove = vi.fn();
  onStage(<ConditionRow condition={condition} onChange={onChange} onRemove={onRemove} />);
  return { onChange, onRemove };
}

const weights = () =>
  ['acq.modeRequired', 'acq.modeOptional', 'acq.modeExcluded'].filter(
    (name) => screen.getByRole('radio', { name }).getAttribute('aria-checked') === 'true',
  );

describe('one condition of a custom format', () => {
  it.each([
    ['acq.modeRequired', { negate: false, required: true }],
    ['acq.modeOptional', { negate: false, required: false }],
    ['acq.modeExcluded', { negate: true, required: true }],
  ])('reads as %s', (weight, flags) => {
    openRow({ ...NAME, ...flags });

    expect(weights()).toEqual([weight]);
  });

  it.each([
    ['acq.modeRequired', { negate: false, required: true }],
    ['acq.modeExcluded', { negate: true, required: true }],
  ])('becomes %s once picked', (weight, flags) => {
    const { onChange } = openRow();

    pressSegment(weight);

    expect(onChange).toHaveBeenCalledWith({ ...NAME, ...flags });
  });

  it('offers every criterion the server knows', () => {
    openRow();

    expect(openSelect('acq.conditionType')).toEqual(
      CONDITION_TYPES.map((type) => `acq.condition.${type}`),
    );
  });

  it('keeps its weight when the criterion changes', () => {
    const { onChange } = openRow({ ...NAME, negate: true, required: true });

    pick('acq.conditionType', 'acq.condition.hdr');

    expect(onChange).toHaveBeenCalledWith({
      type: 'hdr',
      value: null,
      negate: true,
      required: true,
    });
  });

  it('names the criterion it removes', () => {
    const { onRemove } = openRow();

    pressButton('acq.conditionRemoveOf {"name":"acq.condition.releaseTitle"}');

    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
