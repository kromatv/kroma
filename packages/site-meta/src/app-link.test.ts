import { describe, expect, it } from 'vitest';
import { appLink, pageBehind } from './index';
import { packed } from './packed-page';

describe('appLink', () => {
  it('puts the server’s page after the #, which no browser sends to KROMA', () => {
    const link = new URL(appLink('https://films.example.com/join?invite=tok_1'));

    expect(link.origin + link.pathname + link.search).toBe('https://open.kroma.tv/');
    expect(link.hash).toMatch(/^#\/[\dA-Za-z]+$/);
  });

  it('is shorter than the page it opens, whose server it does not spell', () => {
    const page = 'https://kroma.example.ch/movies/3c1f0a9e5b7d2846';

    expect(appLink(page)).toBe('https://open.kroma.tv/#/2gamh0WVZSBCNXElkFx9m1F');
    expect(appLink(page).length).toBeLessThan(page.length);
  });

  it('writes out a page too long to pack', () => {
    const page = `films.example.com/search?q=${'a film '.repeat(400)}`;

    expect(appLink(`https://${page}`)).toBe(`https://open.kroma.tv/#${page}`);
  });
});

describe('pageBehind', () => {
  it.each([
    'https://films.example.com/join?invite=tok_1',
    'https://films.example.com:8443/movies/42?from=mail#cast',
    'http://192.168.1.50:4040/shows/7',
    'http://[fd00::1]:4040/',
  ])('gives back the page the link was made from: %s', (page) => {
    expect(pageBehind(appLink(page))?.href).toBe(page);
  });

  it.each([
    'https://open.kroma.tv/#films.example.com/movies/42',
    'https://open.kroma.tv/#https://films.example.com/movies/42',
  ])('reads a link whose page is written out: %s', (link) => {
    expect(pageBehind(link)?.href).toBe('https://films.example.com/movies/42');
  });

  it.each([
    'javascript:alert(1)',
    'file:///etc/hosts',
    '//evil.example/join',
    'films.example.com@evil.example/join',
    'user:secret@films.example.com/',
    'https://https://films.example.com/',
  ])('refuses a packed %s as it does one written out', (page) => {
    expect(pageBehind(`https://open.kroma.tv/#/${packed(page)}`)).toBeNull();
  });

  it.each([
    'https://open.kroma.tv/',
    'https://open.kroma.tv/#',
    'https://open.kroma.tv/#/',
    'https://open.kroma.tv/#/join?invite=tok_1',
    'https://open.kroma.tv/#/2gamh0WVZSBCNXElkFx9m1',
    'https://open.kroma.tv/#javascript:alert(1)',
    'https://open.kroma.tv/#file:///etc/hosts',
    'https://open.kroma.tv/#https://https://films.example.com/',
    'https://open.kroma.tv/#films.example.com@evil.example/join',
    'https://open.kroma.tv/#user:secret@films.example.com/',
    'https://open.kroma.tv/x#films.example.com/join',
    'https://open.kroma.tv/?x#films.example.com/join',
    'http://open.kroma.tv/#films.example.com/join',
    'https://open.kroma.tv.evil.example/#films.example.com/join',
    'https://films.example.com/join?invite=tok_1',
    'not a link',
  ])('finds no page behind %s', (link) => {
    expect(pageBehind(link)).toBeNull();
  });
});
