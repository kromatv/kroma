import { describe, expect, it } from 'vitest';
import { appLink, pageBehind } from './index';

describe('appLink', () => {
  it('puts the server’s page after the #, which no browser sends to KROMA', () => {
    const link = new URL(appLink('https://films.example.com/join?invite=tok_1'));

    expect(link.href).toBe('https://open.kroma.tv/#films.example.com/join?invite=tok_1');
    expect(link.pathname + link.search).toBe('/');
  });

  it('says so when the server is reached without encryption', () => {
    expect(appLink('http://192.168.1.50:4040/shows/7')).toBe(
      'https://open.kroma.tv/#http://192.168.1.50:4040/shows/7',
    );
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

  it('reads a link whose page was written out in full', () => {
    expect(pageBehind('https://open.kroma.tv/#https://films.example.com/')?.host).toBe(
      'films.example.com',
    );
  });

  it.each([
    'https://open.kroma.tv/',
    'https://open.kroma.tv/#',
    'https://open.kroma.tv/#/join?invite=tok_1',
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
