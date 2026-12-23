import { describe, expect, it } from 'vitest';
import { EVERY_LINE, linesAbout } from './server-log';

const shows = linesAbout('tv.acme.notes');

describe('linesAbout', () => {
  it('shows what the module itself logs', () => {
    expect(shows('[tv.acme.notes] INFO its database was created')).toBe(true);
    expect(shows('[tv.acme.other] INFO its database was created')).toBe(false);
  });

  it('shows a warning that names the module, and no other', () => {
    expect(shows('\u001B[33m WARN\u001B[0m kroma_module_store: refused id=tv.acme.notes')).toBe(
      true,
    );
    expect(shows(' WARN sections: reading the trending list failed page=1')).toBe(false);
  });

  it('shows every error and panic, wherever it comes from', () => {
    expect(shows('2026-12-23T10:36:09Z \u001B[31mERROR\u001B[0m kroma_db: disk full')).toBe(true);
    expect(shows("thread 'main' panicked at src/main.rs:4:5:")).toBe(true);
  });

  it('leaves out the rest of what the server does', () => {
    expect(shows(' INFO jobs: job finished job="tv.acme.notes.pick"')).toBe(false);
    expect(EVERY_LINE(' INFO jobs: job finished')).toBe(true);
  });
});
