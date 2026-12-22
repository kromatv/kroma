// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProfileTiers } from './profile-tiers.component';
import { profile } from './rules.fixtures';
import type { QualityId, QualityProfile, QualityTier } from './rules-schemas';
import { onStage, openSelect, pick, press, pressButton } from './stage.fixture';

const tier = (quality: QualityId, over: Partial<QualityTier> = {}): QualityTier => ({
  name: null,
  qualities: [quality],
  allowed: true,
  ...over,
});

const REMUX = tier('remux-2160p');
const WEB = tier('webdl-1080p', { qualities: ['webdl-1080p', 'bluray-1080p'], name: 'HD' });
const SMALL = tier('webdl-720p', { allowed: false });

const WEB_NAME = 'WEB-DL 1080p · Blu-ray 1080p';

function openTiers(over: Partial<QualityProfile> = {}) {
  const onChange = vi.fn();
  const edited = profile({ tiers: [REMUX, WEB, SMALL], ...over });
  onStage(<ProfileTiers profile={edited} onChange={onChange} />);
  return { edited, onChange };
}

const tick = (name: string) =>
  screen.getByRole('checkbox', { name: `acq.tierAllowedOf {"name":"${name}"}` });

const ticksOf = (title: string) =>
  within(screen.getByRole('table', { name: `acq.ladder ${title}` })).getAllByRole('checkbox');

describe('the ladder of a quality profile', () => {
  it('lists what it accepts apart from what it refuses', () => {
    openTiers();

    expect(ticksOf('acq.tiersAccepted')).toEqual([tick('Remux 2160p'), tick(WEB_NAME)]);
    expect(ticksOf('acq.tiersRefused')).toEqual([tick('WEB-DL 720p')]);
  });

  it('leaves out the list of refused qualities when there is none', () => {
    openTiers({ tiers: [REMUX, WEB] });

    expect(screen.queryByText('acq.tiersRefused')).toBeNull();
  });

  it('marks the one rung upgrades stop at, and gives a rung its name', () => {
    openTiers();

    expect(screen.getAllByText('acq.cutoffHere')).toHaveLength(1);
    expect(screen.getByText('HD')).toBeTruthy();
  });

  it('refuses an accepted quality once it is unticked, moving the target off it', () => {
    const { edited, onChange } = openTiers();

    press(tick(WEB_NAME));

    expect(onChange).toHaveBeenCalledWith({
      ...edited,
      cutoff: 'remux-2160p',
      tiers: [REMUX, { ...WEB, allowed: false }, SMALL],
    });
  });

  it('accepts a refused quality once it is ticked', () => {
    const { edited, onChange } = openTiers();

    press(tick('WEB-DL 720p'));

    expect(onChange).toHaveBeenCalledWith({
      ...edited,
      tiers: [REMUX, WEB, { ...SMALL, allowed: true }],
    });
  });

  it('moves a rung one place up or down', () => {
    const { edited, onChange } = openTiers();

    pressButton(`acq.tierUpOf {"name":"${WEB_NAME}"}`);
    pressButton(`acq.tierDownOf {"name":"${WEB_NAME}"}`);

    expect(onChange.mock.calls).toEqual([
      [{ ...edited, tiers: [WEB, REMUX, SMALL] }],
      [{ ...edited, tiers: [REMUX, SMALL, WEB] }],
    ]);
  });
});

describe('the quality upgrades stop at', () => {
  it('is picked among the accepted ones', () => {
    openTiers();

    expect(openSelect('acq.cutoff')).toEqual(['Remux 2160p', 'WEB-DL 1080p', 'Blu-ray 1080p']);
  });

  it('changes the target of the profile', () => {
    const { edited, onChange } = openTiers();

    pick('acq.cutoff', 'Blu-ray 1080p');

    expect(onChange).toHaveBeenCalledWith({ ...edited, cutoff: 'bluray-1080p' });
  });
});
