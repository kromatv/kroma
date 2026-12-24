import { describe, expect, it } from 'vitest';
import { optOutDone, optOutQuestion } from './block-page';

const HOST = '<b>&"\'.example';
const ESCAPED = '&#60;b&#62;&#38;&#34;&#39;.example';

describe('the opt-out page', () => {
  it('asks in both languages with one button, and answers without it', () => {
    const question = optOutQuestion('kroma.example');
    const answer = optOutDone('kroma.example');

    expect(question).toContain("Ne plus recevoir d'e-mails de kroma.example ?");
    expect(question).toContain('Stop receiving email from kroma.example?');
    expect(question).toContain('<form method="post"><button type="submit">');
    expect(answer).toContain("kroma.example ne vous enverra plus d'e-mails par KROMA.");
    expect(answer).toContain('kroma.example will no longer email you through KROMA.');
    expect(answer).not.toContain('<form');
  });

  it.each([optOutQuestion(HOST), optOutDone(HOST)])('never lets a host write markup', (page) => {
    expect(page).toContain(ESCAPED);
    expect(page).not.toContain('<b>');
  });

  it('is a page no search engine keeps', () => {
    expect(optOutQuestion('kroma.example')).toMatch(/^<!doctype html>.*content="noindex"/);
  });
});
