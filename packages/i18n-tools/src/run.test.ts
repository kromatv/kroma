import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Context } from './context.ts';
import { has, read, removeSets, setOf, write } from './fixture.ts';
import { readLock } from './lock.ts';
import { run } from './run.ts';
import { lockPath } from './set.ts';

afterEach(removeSets);

function workspace() {
  const app = setOf(
    {
      'i18n.json': { source: 'fr' },
      'fr/lang.json': { 'lang.fr': 'Français', 'lang.en': 'Anglais' },
      'fr/nav.json': { 'nav.home': 'Accueil', 'nav.back': 'Retour' },
      'en/lang.json': { 'lang.fr': 'French', 'lang.en': 'English' },
      'en/nav.json': { 'nav.home': 'Home', 'nav.gone': 'Gone' },
    },
    { source: 'fr', fallback: 'en', locales: { en: { stage: 'stable' } } },
  );
  const notes = {
    ...setOf(
      { 'fr.json': { 'note.new': 'Nouvelle' }, 'en.json': { 'note.new': 'New' } },
      app.project,
      'flat',
    ),
    name: 'tv.acme.notes',
  };
  const said: string[] = [];
  const context: Context = {
    sets: [app, notes],
    root: app.dir,
    bin: 'kroma i18n',
    print: (text) => said.push(text),
    atBase: () => null,
  };
  return { app, notes, said, context };
}

describe('running a command', () => {
  it('spells every command for whoever asks for help, and in the refusal of an unknown one', async () => {
    const { context, said } = workspace();

    const code = await run(['--help'], context);

    expect(code).toBe(0);
    expect(said.join('\n')).toContain('usage: kroma i18n <command>');
    await expect(run(['nope'], context)).rejects.toThrow("unknown command 'nope'\n\nusage: kroma");
  });

  it('shows how far every language has come when no command is named', async () => {
    const { context, said } = workspace();

    await run([], context);

    expect(said.join('\n')).toMatch(/en {2}English +stable/);
  });

  it('refuses to run over a workspace that has no catalogs', async () => {
    const { context } = workspace();

    await expect(run(['status'], { ...context, sets: [] })).rejects.toThrow('no catalogs');
  });
});

describe('add', () => {
  it('starts a language, names it everywhere it is owed, and says what comes next', async () => {
    const { app, context, said } = workspace();

    const code = await run(['add', 'de'], context);

    expect(code).toBe(0);
    expect(read(app, 'de/lang.json')).toEqual({ 'lang.de': 'Deutsch' });
    expect(read(app, 'fr/lang.json')['lang.de']).toBe('Allemand');
    expect(read(app, 'en/lang.json')['lang.de']).toBe('German');
    expect(said).toEqual([
      `de  Deutsch: started in ${app.dir}/de`,
      'Translate it:  kroma i18n todo de --out de.todo.json',
      'Ship it:       set its stage to "beta" in i18n.json',
    ]);
  });

  it('leaves the names a language was already given', async () => {
    const { app, context } = workspace();
    write(app, 'fr/lang.json', { 'lang.fr': 'Français', 'lang.de': 'Teuton' });
    write(app, 'en/lang.json', { 'lang.en': 'English', 'lang.de': 'Teutonic' });

    await run(['add', 'de', '--name', 'Hochdeutsch'], context);

    expect(read(app, 'de/lang.json')).toEqual({ 'lang.de': 'Hochdeutsch' });
    expect(read(app, 'fr/lang.json')['lang.de']).toBe('Teuton');
    expect(read(app, 'en/lang.json')['lang.de']).toBe('Teutonic');
  });

  it('starts an empty catalog in a module, which names no language', async () => {
    const { notes, context, said } = workspace();

    await run(['add', 'de'], { ...context, sets: [notes] });

    expect(read(notes, 'de.json')).toEqual({});
    expect(said).toEqual([
      `de  Deutsch: started in ${notes.dir}/de.json`,
      'Translate it:  kroma i18n todo de --out de.todo.json',
    ]);
  });

  it.each([
    [['add'], 'name the locale to add'],
    [['add', 'not a tag'], '"not a tag" is not a language tag'],
    [['add', 'en'], 'en already exists in app'],
  ])('refuses %j', async (argv, why) => {
    const { context } = workspace();

    await expect(run(argv, context)).rejects.toThrow(why);
  });
});

describe('prune', () => {
  it('removes what the source no longer has, and names each key', async () => {
    const { app, context, said } = workspace();

    await run(['prune', 'en'], context);

    expect(read(app, 'en/nav.json')).toEqual({ 'nav.home': 'Home' });
    expect(said).toEqual(['app  en: removed nav.gone']);
  });

  it('touches only the language it was given, and says when there is nothing', async () => {
    const { app, context, said } = workspace();

    await run(['prune', 'de'], context);

    expect(read(app, 'en/nav.json')['nav.gone']).toBe('Gone');
    expect(said).toEqual(['Nothing to prune.']);
  });
});

describe('confirm', () => {
  it('takes the mark of a machine off the translations that hold', async () => {
    const { app, context, said } = workspace();
    const file = join(app.dir, 'back.json');
    writeFileSync(file, JSON.stringify({ app: { 'nav.back': 'Back' } }));
    await run(['fill', 'en', file, '--machine'], context);
    const before = readLock(lockPath(app, 'en')).get('nav.back')?.machine;

    await run(['confirm', 'en', 'nav.'], context);

    expect(before).toBe(true);
    expect(readLock(lockPath(app, 'en')).get('nav.back')?.machine).toBeFalsy();
    expect(said).toContain('app  en: nav.back holds');
  });

  it('says so when nothing is left to confirm, and refuses a language nobody started', async () => {
    const { context, said } = workspace();

    await run(['confirm', 'fr'], context);

    expect(said).toEqual(['Nothing outdated or unreviewed to confirm.']);
    await expect(run(['confirm', 'it'], context)).rejects.toThrow('kroma i18n add it');
    await expect(run(['confirm'], context)).rejects.toThrow('name a locale');
  });
});

describe('fill', () => {
  it('leaves out what is no message, and fails for it', async () => {
    const { app, context, said } = workspace();
    const file = join(app.dir, 'back.json');
    writeFileSync(file, JSON.stringify({ app: { 'nav.back': 'Back', 'nav.nope': 'No' } }));

    const code = await run(['fill', 'en', file], context);

    expect(code).toBe(1);
    expect(read(app, 'en/nav.json')).not.toHaveProperty('nav.nope');
    expect(said).toEqual(['app  en: 1 written', 'app  en: nav.nope is no message, left out']);
  });

  it('refuses a file for a set the workspace does not have, or none at all', async () => {
    const { app, context } = workspace();
    const file = join(app.dir, 'back.json');
    writeFileSync(file, JSON.stringify({ other: { 'nav.back': 'Back' } }));

    await expect(run(['fill', 'en', file], context)).rejects.toThrow('names "other"');
    await expect(run(['fill', 'en'], context)).rejects.toThrow('usage: kroma i18n fill');
  });
});

describe('note', () => {
  it('writes a note a translator reads with the message, and removes it', async () => {
    const { context, said } = workspace();

    await run(['note', 'nav.back', 'A button'], context);
    await run(['todo', 'en', 'nav.back'], context);
    await run(['note', 'nav.back', ''], context);

    expect(said[0]).toBe('Note on nav.back written.');
    expect(JSON.parse(said[1] ?? '').app['nav.back']).toMatchObject({ note: 'A button' });
    expect(said[2]).toBe('Note on nav.back removed.');
    await expect(run(['note', 'nav.back'], context)).rejects.toThrow('usage: kroma i18n note');
  });
});

describe('todo', () => {
  it('writes the work to a file when asked, and says how much of it there is', async () => {
    const { app, context, said } = workspace();
    const out = join(app.dir, 'work.json');

    await run(['todo', 'en', '--out', out, '--set', 'app'], context);

    const work = JSON.parse(readFileSync(out, 'utf8'));
    expect(Object.keys(work.app)).toEqual(['nav.back']);
    expect(said).toEqual([`1 messages to translate, written to ${out}`]);
  });
});

describe('types', () => {
  it('names the files it wrote, then says there is nothing to write', async () => {
    const { context, said } = workspace();

    await run(['types'], context);
    const wrote = said.splice(0);
    await run(['types'], context);

    expect(wrote.length).toBeGreaterThan(0);
    expect(wrote.every((line) => line.startsWith('wrote '))).toBe(true);
    expect(said).toEqual(['The key types are current.']);
  });
});

describe('unused', () => {
  it('gives the keys no source file names as data, and says when every one is named', async () => {
    const { app, context, said } = workspace();
    const code = join(app.dir, 'nav.ts');
    writeFileSync(code, "t('nav.home');");
    await run(['unused', '--json'], context);

    writeFileSync(code, "t('nav.home'); t('nav.back'); t('lang.fr'); t('lang.en');");
    await run(['unused'], context);

    expect(JSON.parse(said[0] ?? '')).toContain('nav.back');
    expect(said[1]).toBe('Every message is named somewhere.');
  });
});

describe('the keys of a module', () => {
  it('writes a message into the one file a module has, picked by name', async () => {
    const { notes, context, said } = workspace();

    await run(['new', 'note.old', 'Ancienne', 'en=Old', '--set', 'tv.acme.notes'], context);

    expect(read(notes, 'en.json')).toMatchObject({ 'note.old': 'Old' });
    expect(said).toContain('note.old written to tv.acme.notes in fr, en');
  });

  it.each([
    [['new', 'note.old', 'x', '--set', 'nope'], '"nope" is no set of this workspace'],
    [['new', 'note.old'], 'usage: kroma i18n new'],
    [['new', 'nav.old', 'x', 'Old'], '"Old" is not <locale>=<text>'],
    [['new', 'nav.old', 'x', '--file', 'lang'], 'nav.old cannot live in lang.json'],
    [['rename', 'nav.home'], 'usage: kroma i18n rename'],
    [['rm'], 'usage: kroma i18n rm'],
    [['rm', 'nav.nope'], 'nav.nope is no message'],
  ])('refuses %j', async (argv, why) => {
    const { app, context } = workspace();

    await expect(run(argv, context)).rejects.toThrow(why);
    expect(has(app, 'fr/lang/lang.json')).toBe(false);
  });
});
