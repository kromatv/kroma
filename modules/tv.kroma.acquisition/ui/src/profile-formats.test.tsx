// @vitest-environment jsdom
import { declared } from '@kromatv/ui/testing';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProfileFormats } from './profile-formats.component';
import { customFormat, profile } from './rules.fixtures';
import type { CustomFormat, QualityProfile } from './rules-schemas';
import { fill, onStage, fieldOf } from './stage.fixture';

const VFF = customFormat();
const HEVC = customFormat({ id: 'hevc', name: 'HEVC' });
const CAM = customFormat({ id: 'cam', name: 'CAM' });

function openScores(
  over: Partial<QualityProfile> = {},
  formats: CustomFormat[] = [CAM, VFF, HEVC],
) {
  const onChange = vi.fn();
  const edited = profile({ formatScores: { hevc: 400, cam: -500 }, ...over });
  onStage(<ProfileFormats profile={edited} formats={formats} onChange={onChange} />);
  return { edited, onChange };
}

const scoreTable = () => screen.getByRole('table', { name: 'acq.formatScores' });

const scoreOf = (name: string) => `acq.scoreOf {"name":"${name}"}`;

const ink = (name: string) => declared(within(scoreTable()).getByText(name), 'color');

describe('the scores a quality profile gives', () => {
  it('have nothing to score while the server knows no format', () => {
    openScores({}, []);

    expect(screen.getByText('acq.formatsEmpty')).toBeTruthy();
    expect(screen.getByText('acq.formatsEmptyHint')).toBeTruthy();
    expect(screen.queryByLabelText('acq.minFormatScore')).toBeNull();
  });

  it('list the best format first, one without a score at zero', () => {
    openScores();

    const fields = within(scoreTable()).getAllByRole('textbox');

    expect(fields.map((field) => field.getAttribute('aria-label'))).toEqual(
      ['HEVC', 'VFF', 'CAM'].map(scoreOf),
    );
    expect(fieldOf(scoreOf('VFF')).value).toBe('0');
  });

  it('ink a format by the sign of its score', () => {
    openScores();

    expect(new Set([ink('HEVC'), ink('VFF'), ink('CAM')]).size).toBe(3);
  });

  it('change one format and leave the others', () => {
    const { edited, onChange } = openScores();

    fill(scoreOf('VFF'), '250');

    expect(onChange).toHaveBeenCalledWith({
      ...edited,
      formatScores: { hevc: 400, cam: -500, vff: 250 },
    });
  });

  it.each([
    ['acq.minFormatScore', 'minFormatScore'],
    ['acq.upgradeUntilScore', 'upgradeUntilScore'],
    ['acq.minUpgradeIncrement', 'minUpgradeIncrement'],
  ])('come with the threshold %s', (label, field) => {
    const { edited, onChange } = openScores();

    fill(label, '150');

    expect(onChange).toHaveBeenCalledWith({ ...edited, [field]: 150 });
  });
});

describe('the reach of the upgrades', () => {
  it('is warned about when they stop below the best score', () => {
    openScores({ upgradeUntilScore: 100 });

    expect(screen.getByText('acq.upgradeReachTitle')).toBeTruthy();
    expect(screen.getByText('acq.upgradeReachHint {"have":100,"need":400}')).toBeTruthy();
  });

  it.each([
    ['they go as far as the best score', { upgradeUntilScore: 400 }],
    ['no format is worth anything', { formatScores: { cam: -500 } }],
  ])('goes without saying when %s', (_, over) => {
    openScores(over);

    expect(screen.queryByText('acq.upgradeReachTitle')).toBeNull();
  });
});
