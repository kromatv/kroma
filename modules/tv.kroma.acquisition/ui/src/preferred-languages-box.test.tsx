// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PreferredLanguagesBox } from './preferred-languages-box.component';
import { customFormat, profile } from './rules.fixtures';
import type { CustomFormat } from './rules-schemas';
import { onStage, pressButton } from './stage.fixture';

const VFF = customFormat({ id: 'vff', name: 'VFF' });
const VFQ = customFormat({ id: 'vfq', name: 'VFQ' });

function openBox(formats: CustomFormat[]) {
  const onChange = vi.fn();
  const edited = profile({ formatScores: { vfq: 50 } });
  onStage(<PreferredLanguagesBox profile={edited} formats={formats} onChange={onChange} />);
  return { edited, onChange };
}

describe('the preferred languages of a quality profile', () => {
  it('have nothing to offer without a format', () => {
    openBox([]);

    expect(screen.queryByText('acq.preferredLanguages')).toBeNull();
  });

  it('propose scores next to the ones held, and change nothing yet', () => {
    const { onChange } = openBox([VFQ, VFF]);

    pressButton('acq.preferredPropose');

    expect(screen.getByText('acq.preferredFromTo {"from":0,"to":1000}')).toBeTruthy();
    expect(screen.getByText('acq.preferredFromTo {"from":50,"to":900}')).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('offer to work them out again once proposed', () => {
    openBox([VFF]);

    pressButton('acq.preferredPropose');

    expect(screen.getByRole('button', { name: 'acq.preferredRecompute' })).toBeTruthy();
  });

  it('put the proposed scores on the profile when they are taken', () => {
    const { edited, onChange } = openBox([VFQ, VFF]);
    pressButton('acq.preferredPropose');

    pressButton('acq.preferredApply');

    expect(onChange).toHaveBeenCalledWith({ ...edited, formatScores: { vff: 1000, vfq: 900 } });
  });

  it('say so when no format names a dub', () => {
    openBox([customFormat({ id: 'hevc', name: 'HEVC' })]);

    pressButton('acq.preferredPropose');

    expect(screen.getByText('acq.preferredNoFormats')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'acq.preferredApply' })).toBeNull();
  });
});
