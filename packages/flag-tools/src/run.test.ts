import { describe, expect, it } from 'vitest';
import { checkout, LIST, RUST } from './checkout.fixture.ts';
import { run } from './run.ts';

const NEW = ['new', 'previewClips', 'Preview clips', 'A clip plays.'];

describe('flags new', () => {
  it('writes a beta in the list, on the server and in its words', () => {
    const { context, read, words } = checkout();

    run([...NEW, '--fr', 'Extraits', '--fr-hint', 'Un extrait se lance.'], context);

    expect(JSON.parse(read(LIST))).toEqual({ previewClips: 'beta', rooms: 'released' });
    expect(read(RUST)).toContain('Flag::PreviewClips => ("previewClips", Stage::Beta),');
    expect(words('en')).toMatchObject({
      'flags.previewClips': 'Preview clips',
      'flags.previewClipsHint': 'A clip plays.',
    });
    expect(words('fr')).toMatchObject({
      'flags.previewClips': 'Extraits',
      'flags.previewClipsHint': 'Un extrait se lance.',
    });
  });

  it('says how to use it in an app and on the server', () => {
    const { context, said } = checkout();

    run(NEW, context);

    const [answer] = said;
    expect(answer).toContain("useFlag('previewClips')");
    expect(answer).toContain('flags::is_on(&state, Flag::PreviewClips, &user)');
    expect(answer).toContain('off until an owner turns it on');
    expect(answer).toContain('in French and the other languages');
  });

  it('starts a feature on for everyone when it is already finished', () => {
    const { context, said, read } = checkout();

    run([...NEW, '--released'], context);

    expect(JSON.parse(read(LIST))).toMatchObject({ previewClips: 'released' });
    expect(said[0]).toContain('on for everyone until an owner turns it off');
  });

  it('asks for what the command line leaves out, and makes the key from the name', () => {
    const answers = ['Preview clips', 'A clip plays.', '', 'Extraits', 'Un extrait se lance.'];
    const { context, read, words } = checkout({}, answers);

    run(['new'], context);

    expect(JSON.parse(read(LIST))).toEqual({ previewClips: 'beta' });
    expect(words('fr')).toMatchObject({ 'flags.previewClips': 'Extraits' });
  });

  it('makes the key from the name when nobody types one', () => {
    const { context, read } = checkout();
    const typed = ['"Preview" clips', 'A clip plays.'];

    run(['new'], { ...context, ask: () => typed.shift() ?? null });

    expect(JSON.parse(read(LIST))).toMatchObject({ previewClips: 'beta' });
  });

  it('asks for no sentence in French once its name there is left for later', () => {
    const { context, asked, words } = checkout({}, ['Preview clips', 'A clip plays.']);

    run(['new'], context);

    expect(asked).toHaveLength(4);
    expect(words('fr')).not.toHaveProperty(['flags.previewClips']);
  });

  it('leaves French for later when only its name is given', () => {
    const { context, words } = checkout();

    run([...NEW, '--fr', 'Extraits'], context);

    expect(words('fr')).not.toHaveProperty(['flags.previewClips']);
  });

  it('says how it is written where nobody can answer', () => {
    const { context, read } = checkout();

    expect(() => run(['new', 'previewClips'], context)).toThrow('usage: bun run flags new');
    expect(JSON.parse(read(LIST))).toEqual({ rooms: 'released' });
  });

  it('refuses a flag that exists, and a key the code cannot spell', () => {
    const { context } = checkout();

    expect(() => run(['new', 'rooms', 'Rooms', 'Again.'], context)).toThrow('already exists');
    expect(() => run(['new', 'preview-clips', 'Clips', 'A clip.'], context)).toThrow();
  });
});

describe('flags', () => {
  it('lists each one with its stage, its name and how often it is asked for', () => {
    const { context, said, put } = checkout();
    put('app/a.tsx', `useFlag('rooms');\n<Feature flag="rooms" />;`);
    put('app/a.test.tsx', `useFlag('rooms');`);

    run([], context);

    expect(said).toEqual(['rooms   released   Rooms   2 uses']);
  });

  it('lines up what it says of several', () => {
    const { context, said, put } = checkout({ rooms: 'released', previewClips: 'beta' });
    put('app/a.tsx', `useFlag('rooms');\nuseFlag('previewClips');`);

    run(['list'], context);

    expect(said.slice(0, 2)).toEqual([
      'previewClips   beta               1 use',
      'rooms          released   Rooms   1 use',
    ]);
  });

  it('says when a flag has a name and no sentence', () => {
    const { context, said, put } = checkout();
    put('app/a.tsx', `useFlag('rooms');`);
    put('packages/core/src/locales/en/flags.json', '{ "flags.rooms": "Rooms" }');

    run(['list'], context);

    expect(said.slice(1)).toEqual([expect.stringContaining('rooms has no name or no sentence')]);
  });

  it('says which one does nothing, has no words or is unknown to the server', () => {
    const { context, said, put } = checkout({ clips: 'beta', rooms: 'released' });
    put('app/a.test.tsx', `useFlag('clips');`);
    put('app/a.tsx', `useFlag('rooms');`);
    put(RUST, '');

    run(['list'], context);

    expect(said.slice(2)).toEqual([
      expect.stringContaining('flags sync'),
      expect.stringContaining('clips has no name'),
      expect.stringContaining('clips does nothing'),
    ]);
  });
});

describe('flags where', () => {
  it('names every line that asks for it, in TypeScript and in Rust', () => {
    const { context, said, put } = checkout();
    put('app/a.tsx', `\nuseFlag('rooms');\nuseFlag('clips');`);
    put('server/src/a.rs', 'flags::is_on(&state, Flag::Rooms, &user)');

    run(['where', 'rooms'], context);

    expect(said).toEqual(['rooms: 2 uses', '  app/a.tsx:2', '  server/src/a.rs:1']);
  });

  it('refuses a flag there is not', () => {
    const { context } = checkout();

    expect(() => run(['where', 'clips'], context)).toThrow('clips is no flag. There are rooms');
    expect(() => run(['where'], context)).toThrow('nothing is no flag');
  });
});

describe('flags release', () => {
  it('turns a beta on for everyone', () => {
    const { context, read } = checkout({ rooms: 'beta' });

    run(['release', 'rooms'], context);

    expect(JSON.parse(read(LIST))).toEqual({ rooms: 'released' });
    expect(read(RUST)).toContain('Flag::Rooms => ("rooms", Stage::Released),');
  });
});

describe('flags rm', () => {
  it('takes it out of the list, the server and every language', () => {
    const { context, said, read, words } = checkout();

    run(['rm', 'rooms'], context);

    expect(JSON.parse(read(LIST))).toEqual({});
    expect(read(RUST)).not.toContain('Rooms');
    expect([words('en'), words('fr')]).toEqual([{}, {}]);
    expect(said).toEqual(['rooms is gone.']);
  });

  it('names the lines that are left to change', () => {
    const { context, said, put } = checkout();
    put('app/a.tsx', `useFlag('rooms');`);

    run(['rm', 'rooms'], context);

    expect(said.slice(1)).toEqual(['  app/a.tsx:1']);
  });

  it('takes out a flag that never got its words', () => {
    const { context, read } = checkout({ clips: 'beta' });

    run(['rm', 'clips'], context);

    expect(JSON.parse(read(LIST))).toEqual({});
  });
});

describe('flags sync', () => {
  it('writes the server a list changed by hand', () => {
    const { context, put, read } = checkout();
    put(LIST, '{ "rooms": "released", "clips": "beta" }');

    run(['sync'], context);

    expect(read(RUST)).toContain('Flag::Clips => ("clips", Stage::Beta),');
  });
});

describe('the command line', () => {
  it('says what it can do', () => {
    const { context, said } = checkout();

    run(['help'], context);

    expect(said[0]).toContain('usage: bun run flags');
  });

  it('refuses a command it does not have', () => {
    const { context } = checkout();

    expect(() => run(['toggle'], context)).toThrow("unknown command 'toggle'");
  });
});
