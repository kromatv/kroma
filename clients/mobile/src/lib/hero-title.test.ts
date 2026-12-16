import { describe, expect, it } from 'vitest';
import { heroTitle } from './hero-title';

const PHONE_COLUMN = 358;

describe('the title a title page sets over its artwork', () => {
  it('keeps a short title on one line at the largest size', () => {
    expect(heroTitle('The Office', PHONE_COLUMN)).toEqual({ text: 'The Office', size: 40 });
  });

  it('steps a title down before breaking it, while one line still reads large', () => {
    expect(heroTitle('Planète Terre II', PHONE_COLUMN)).toEqual({
      text: 'Planète Terre II',
      size: 36,
    });
  });

  it('breaks a long title into two lines of near equal length', () => {
    const set = heroTitle('Dune : Deuxième partie', PHONE_COLUMN);

    expect(set.text).toBe('Dune :\nDeuxième partie');
    expect(set.size).toBe(36);
  });

  it('balances the lines rather than filling the first one', () => {
    const set = heroTitle('The Lord of the Rings The Return of the King', PHONE_COLUMN);

    expect(set.text).toBe('The Lord of the Rings\nThe Return of the King');
  });

  it('counts a wide script glyph as a full em', () => {
    const set = heroTitle('千と千尋の神隠し千と千尋の神隠し', PHONE_COLUMN);

    expect(set).toEqual({ text: '千と千尋の神隠し千と千尋の神隠し', size: 28 });
  });

  it('sets a title larger in a wider column', () => {
    expect(heroTitle('Dune : Deuxième partie', 640).size).toBe(40);
  });
});
