// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { appWords, exampleCode, exampleFile, exampleWords } from './example';

describe('the example', () => {
  it('opens a file whole, or the part an anchor starts', () => {
    const whole = exampleFile('server/src/kept.rs');
    const part = exampleCode('server/src/kept.rs', 'pub async fn list');

    expect(whole.code).toContain('pub async fn list');
    expect(part.lines.length).toBeLessThan(whole.lines.length);
  });

  it('says what the module says, with its values in place', () => {
    const plain = exampleWords('page.title');

    expect(plain).not.toBe('page.title');
    expect(exampleWords('no.such.key')).toBe('no.such.key');
  });

  it('borrows the words of the app', () => {
    expect(appWords('install')).toBe('Install');
  });
});
