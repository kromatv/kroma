import { describe, expect, it, vi } from 'vitest';
import { report } from './log';

describe('report', () => {
  it('records what failed and its detail in the worker log', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    report('registry skipped', 'lumen', 'offline');

    expect(logged).toHaveBeenCalledWith('registry skipped', 'lumen', 'offline');
  });
});
