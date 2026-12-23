import { afterEach, describe, expect, it } from 'vitest';
import type { Context } from './context.ts';
import { read, removeSets, setOf } from './fixture.ts';
import type { TranslationRequest } from './translate.ts';
import { translateCommand } from './translate-command.ts';

afterEach(removeSets);

function workspace() {
  const project = { source: 'fr', fallback: 'en' };
  const app = setOf(
    {
      'fr/nav.json': { 'nav.back': 'Retour', 'nav.home': 'Accueil', 'nav.next': 'Suite' },
      'en/nav.json': { 'nav.home': 'Home' },
    },
    project,
  );
  const notes = {
    ...setOf({ 'fr.json': { 'note.new': 'Nouvelle' }, 'en.json': {} }, project, 'flat'),
    name: 'tv.acme.notes',
  };
  const said: string[] = [];
  const context: Context = {
    sets: [app, notes],
    root: app.dir,
    bin: 'kroma i18n',
    print: (text) => said.push(text),
  };
  const asked: TranslationRequest[] = [];
  const answering = (text: string) => (request: TranslationRequest) => {
    asked.push(request);
    return Promise.resolve(
      Object.fromEntries(Object.keys(request.messages).map((key) => [key, text])),
    );
  };
  return { app, notes, said, context, asked, answering };
}

describe('translate', () => {
  it('fills what every set lacks, and says how far it is after each batch', async () => {
    const { app, notes, said, context, asked, answering } = workspace();

    const code = await translateCommand(context, ['en', '--batch', '1'], answering('Text'));

    expect(code).toBe(0);
    expect(asked.map(({ messages }) => Object.keys(messages))).toEqual([
      ['nav.back'],
      ['nav.next'],
      ['note.new'],
    ]);
    expect(read(app, 'en/nav.json')).toMatchObject({ 'nav.back': 'Text', 'nav.home': 'Home' });
    expect(read(notes, 'en.json')).toEqual({ 'note.new': 'Text' });
    expect(said).toEqual([
      'app  en: 1 of 2',
      'app  en: 2 of 2',
      'tv.acme.notes  en: 1 of 1',
      'Read them, then: kroma i18n confirm en',
    ]);
  });

  it('asks only for the set, the prefix and the number it is given', async () => {
    const { context, asked, answering } = workspace();
    const args = ['en', 'nav.', '--set', 'app', '--limit', '1'];

    await translateCommand(context, args, answering('Text'));

    expect(asked.map(({ messages }) => Object.keys(messages))).toEqual([['nav.back']]);
  });

  it('fails when an answer had to be left out, and says why', async () => {
    const { app, context, said, answering } = workspace();

    const code = await translateCommand(context, ['en', 'nav.back'], answering('{nope}'));

    expect(code).toBe(1);
    expect(read(app, 'en/nav.json')).toEqual({ 'nav.home': 'Home' });
    expect(said).toContain('app  en: nav.back names {nope}, left out');
  });

  it('asks for nothing in the language the messages are written in', async () => {
    const { context, asked, answering } = workspace();

    expect(await translateCommand(context, ['fr'], answering('Text'))).toBe(0);
    expect(asked).toEqual([]);
  });

  it('refuses no language, and one nobody started', async () => {
    const { context, answering } = workspace();

    await expect(translateCommand(context, [], answering('Text'))).rejects.toThrow(
      'usage: kroma i18n translate',
    );
    await expect(translateCommand(context, ['it'], answering('Text'))).rejects.toThrow(
      'start it with `kroma i18n add it`',
    );
  });
});
