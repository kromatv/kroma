// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { wash } from './art-styles';

const background = (style: object): unknown => Reflect.get(style, 'backgroundImage');

describe('art styles', () => {
  it('registers one wash per colour pair and angle, and shares it', () => {
    const a = wash('#111111', '#222222');
    expect(background(a)).toBe('linear-gradient(158deg, #111111, #222222)');
    expect(wash('#111111', '#222222')).toBe(a);
    expect(background(wash('#111111', '#222222', 90))).toBe(
      'linear-gradient(90deg, #111111, #222222)',
    );
  });
});
