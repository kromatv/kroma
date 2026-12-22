// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProfileRules } from './profile-rules.component';
import { profile } from './rules.fixtures';
import type { QualityProfile } from './rules-schemas';
import { fill, onStage, press, pressSegment, fieldOf } from './stage.fixture';

function openRules(over: Partial<QualityProfile> = {}) {
  const onChange = vi.fn();
  const edited = profile(over);
  onStage(<ProfileRules profile={edited} onChange={onChange} />);
  return { edited, onChange };
}

const isPicked = (name: string) =>
  screen.getByRole('radio', { name }).getAttribute('aria-checked') === 'true';

describe('the rules of a quality profile', () => {
  it.each([
    ['acq.upgradesAllowed', 'upgradesAllowed', false],
    ['acq.addBeside', 'addBeside', true],
  ])('switch %s', (name, field, next) => {
    const { edited, onChange } = openRules();

    press(screen.getByRole('switch', { name }));

    expect(onChange).toHaveBeenCalledWith({ ...edited, [field]: next });
  });

  it('ask for a number of seeders', () => {
    const { edited, onChange } = openRules();

    fill('acq.minSeeders', '5');

    expect(onChange).toHaveBeenCalledWith({ ...edited, minSeeders: 5 });
  });

  it('prefer no protocol until one is picked', () => {
    const { edited, onChange } = openRules();
    expect(isPicked('acq.protocolAny')).toBe(true);

    pressSegment('protocol.usenet');

    expect(onChange).toHaveBeenCalledWith({ ...edited, preferredProtocol: 'usenet' });
  });

  it('go back to any protocol', () => {
    const { edited, onChange } = openRules({ preferredProtocol: 'torrent' });
    expect(isPicked('protocol.torrent')).toBe(true);

    pressSegment('acq.protocolAny');

    expect(onChange).toHaveBeenCalledWith({ ...edited, preferredProtocol: '' });
  });

  it.each([
    ['acq.mustContain', 'mustContain'],
    ['acq.mustNotContain', 'mustNotContain'],
  ])('read one term per line in %s', (label, field) => {
    const { edited, onChange } = openRules({ [field]: ['MULTi', 'VFF'] });
    expect(fieldOf(label).value).toBe('MULTi\nVFF');

    fill(label, 'MULTi\n VFQ \n\n');

    expect(onChange).toHaveBeenCalledWith({ ...edited, [field]: ['MULTi', 'VFQ'] });
  });

  it('keep the line begun in a box of terms', () => {
    openRules({ mustContain: ['MULTi'] });

    fill('acq.mustContain', 'MULTi\n');

    expect(fieldOf('acq.mustContain').value).toBe('MULTi\n');
  });
});
