import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { vi } from 'vitest';

/** An empty folder for one test. */
export function emptyFolder(): string {
  return mkdtempSync(join(tmpdir(), 'kroma-trials-test-'));
}

/** Puts programs of a few lines of shell in front of the real ones, and gives what they were asked,
 * one line a call. */
export function fakePrograms(programs: Readonly<Record<string, string>>): () => string[] {
  const folder = emptyFolder();
  const asked = join(folder, 'asked');
  writeFileSync(asked, '');
  for (const [name, body] of Object.entries(programs)) {
    const lines = ['#!/bin/sh', `echo "${name} $*" >> "${asked}"`, `cd "${folder}"`, body, ''];
    writeFileSync(join(folder, name), lines.join('\n'), { mode: 0o755 });
  }
  vi.stubEnv('PATH', [folder, process.env.PATH].join(delimiter));
  return () => readFileSync(asked, 'utf8').trim().split('\n');
}

/** Makes a picture hold the words that `says` gives, which the programs that read pictures then find
 * in it. */
export function fakePictures(says: () => string): (file: string) => Promise<void> {
  const row = '5\\t1\\t1\\t1\\t1\\t1\\t0\\t0\\t10\\t10\\t95\\t%s\\n';
  fakePrograms({
    tesseract: `echo level; for word in $(cat "$1"); do printf '${row}' "$word"; done`,
    convert: 'for last; do :; done; cp "$1" "$last"',
  });
  return async (file) => writeFileSync(file, says());
}
