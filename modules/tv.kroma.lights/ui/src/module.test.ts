import { describe, expect, it } from 'vitest';
import lightsModule from './module';

describe('lightsModule', () => {
  it('takes its identity from the shared manifest and links its page in the space of every account', () => {
    expect(lightsModule.id).toBe('tv.kroma.lights');
    expect(lightsModule.navItems).toEqual([
      { label: 'nav.lights', icon: 'lights', section: 'library', to: '/lights' },
    ]);
  });
});
