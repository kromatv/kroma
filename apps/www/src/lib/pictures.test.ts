import { describe, expect, it } from 'vitest';
import { liveKromie, picture } from './pictures.ts';
import { SCENES } from './reel.ts';

describe('picture', () => {
  it('has the stage and the menu of every film of the reel', () => {
    for (const { id } of SCENES) {
      for (const name of [`stage-${id}`, `stage-${id}-small`, `stage-tall-${id}`, `menu-${id}`]) {
        expect(picture(name)).toContain(`${name}.webp`);
      }
    }
  });

  it('refuses a name it does not have', () => {
    expect(() => picture('stage-none')).toThrow('No picture is called stage-none');
  });
});

describe('liveKromie', () => {
  it('has the first instant of what a Kromie does', () => {
    expect(liveKromie('think')).toContain('live/think.webp');
  });
});
