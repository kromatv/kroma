import { describe, expect, it } from 'vitest';
import { codeWords, promptedLines, typedWords } from './code-words';

const kindsOf = (code: string, language: 'shell' | 'yaml') =>
  codeWords(code, language)
    .flat()
    .filter(({ text }) => text.trim())
    .map(({ text, kind }) => `${text} ${kind}`);

describe('codeWords', () => {
  it('tells a program from its options and what they are given', () => {
    const kinds = kindsOf('docker run -d --name kroma \\\n  -p 4040:4040 \\\n  image', 'shell');

    expect(kinds).toEqual([
      'docker program',
      'run program',
      '-d flag',
      '--name flag',
      'kroma value',
      '\\ comment',
      '-p flag',
      '4040:4040 value',
      '\\ comment',
      'image value',
    ]);
  });

  it('tells the name of a setting from its value, and a remark from both', () => {
    const kinds = kindsOf('# From the repo:\nKROMA_MEDIA_DIRS=/mnt/media cargo run', 'shell');

    expect(kinds).toEqual([
      '# From the repo: comment',
      'KROMA_MEDIA_DIRS= name',
      '/mnt/media value',
      'cargo program',
      'run program',
    ]);
  });

  it('takes a word for a setting only when it is given something', () => {
    expect(kindsOf('EMPTY= KROMA a=b', 'shell')).toEqual([
      'EMPTY= name',
      'KROMA program',
      'a=b value',
    ]);
  });

  it('reads a compose file', () => {
    const kinds = kindsOf('services:\n  image: kroma # ours\n    - "4040:4040"', 'yaml');

    expect(kinds).toEqual([
      'services: flag',
      'image: flag',
      'kroma value',
      '# ours comment',
      '- comment',
      '"4040:4040" value',
    ]);
  });

  it('leaves a text in one colour', () => {
    expect(codeWords('https://packages.kroma.tv', 'text')).toEqual([
      [{ text: 'https://packages.kroma.tv', kind: 'plain' }],
    ]);
  });

  it('loses nothing of the code', () => {
    const code = 'services:\n  kroma:\n    ports:\n      - "4040:4040"\n';

    const written = codeWords(code, 'yaml').map((line) => line.map(({ text }) => text).join(''));

    expect(written.join('\n')).toBe(code);
  });
});

describe('promptedLines', () => {
  it('asks for a command once, however many lines it takes, and never for a remark', () => {
    const asked = promptedLines('# From the repo:\ncd server\ndocker run \\\n  -d');

    expect(asked).toEqual([false, true, true, false]);
  });
});

describe('typedWords', () => {
  const lines = codeWords('docker run \\\n  -d', 'shell');

  it('stops in the middle of a word, and keeps the place of the rest', () => {
    const [first, second] = typedWords(lines, 9);

    expect(first?.shown.map(({ text }) => text).join('')).toBe('docker ru');
    expect(first?.ahead).toBe('n \\');
    expect(second).toEqual({ shown: [], ahead: '  -d' });
  });

  it('counts the end of a line as one more character', () => {
    const [, second] = typedWords(lines, 15);

    expect(second).toEqual({ shown: [{ text: '  ', kind: 'plain' }], ahead: '-d' });
  });

  it('shows everything at the end', () => {
    const typed = typedWords(lines, 999);

    expect(typed.map(({ ahead }) => ahead)).toEqual(['', '']);
    expect(typed.map(({ shown }) => shown)).toEqual(lines);
  });
});
