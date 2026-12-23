import { describe, expect, it } from 'vitest';
import { liveKromie, picture } from './pictures.ts';
import { SCENES } from './reel.ts';

describe('picture', () => {
  it('has what KROMA shows over every film of the reel', () => {
    for (const { id } of SCENES) {
      expect(picture(`menu-${id}`)).toContain(`menu-${id}.webp`);
    }
  });

  it('refuses a name it does not have', () => {
    expect(() => picture('menu-none')).toThrow('No picture is called menu-none');
  });
});

describe('liveKromie', () => {
  it('has the first instant of what a Kromie does', () => {
    expect(liveKromie('think')).toContain('live/think.webp');
  });
});
