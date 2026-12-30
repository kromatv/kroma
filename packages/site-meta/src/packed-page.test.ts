import { describe, expect, it } from 'vitest';
import { packed, unpacked } from './packed-page';

const ID = '07df5ffbd14ece51';
const TOKEN = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';
const EVERY_SIGN = String.fromCharCode(...Array.from({ length: 94 }, (_, at) => 33 + at));

describe('a packed page', () => {
  it.each([
    ['2gFxdI5m8PNi9n2q6wiWWaB', `kroma.example.ch/movies/${ID}`],
    ['PacHJLoGmLESSiDf7wV6fZj1qJx', `films.example.com/shows/${ID}`],
    ['LFTR0Cfo0NmeFmxlDjyZo9awPOl2prvIN', `http://192.168.1.50:4040/movies/${ID}`],
    [
      'HZ18nznQP3TPpicFvHwq28lcmZDvUU4OF4hb1ioZTLhAIB83EwwyeRkSEHKcMs',
      `films.example.com/join?invite=${TOKEN}`,
    ],
    [
      'ycvmQnOPDLOLVknmzFvlTVDdAAuihCBmO0HFV9mm2DuPyawwWYIPnXwMyX',
      `films.example.com/together/${ID}07?key=${ID}07${ID}07`,
    ],
  ])('%s, in a link already sent, goes on leading to its page', (letters, page) => {
    expect(unpacked(letters)).toBe(page);
    expect(packed(page)).toBe(letters);
  });

  it.each([
    '',
    'home.test',
    'films.example.com:8443/people/Some%20One?x=ABC&b=1#cast',
    '[fd00::1]:4040/',
    `a${ID}${ID}0/0000000000000000/ffffffffffffffff`,
    '07DF5FFBD14ECE51',
    '<id>',
    EVERY_SIGN,
  ])('gives back %s, sign for sign', (page) => {
    expect(unpacked(packed(page) ?? '-')).toBe(page);
  });

  it('is made of letters and digits alone, which no message cuts or changes', () => {
    expect(packed(`${EVERY_SIGN}${ID}`)).toMatch(/^[\dA-Za-z]+$/);
  });

  it.each([
    ['holds a character no address has', 'films.example.com/é'],
    ['is far too long', 'films.example.com/'.repeat(500)],
  ])('is none when the page %s', (_, page) => {
    expect(packed(page)).toBeNull();
  });

  it.each([
    ['cut', '2gFxdI5m8PNi9n2q6wiWWa'],
    ['longer by a letter', '2gFxdI5m8PNi9n2q6wiWWaB0'],
    ['written out', 'films.example.com'],
    ['nothing', ''],
    ['too long to be one', '2'.repeat(2001)],
    ['made up', 'z'.repeat(2000)],
    ['a number no page has', '1'],
  ])('is not read when it is %s', (_, letters) => {
    expect(unpacked(letters)).toBeNull();
  });
});
