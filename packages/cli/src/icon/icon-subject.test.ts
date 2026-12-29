import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { manifestOf } from '../module-files.fixture';
import { readIconFile } from './icon-file';
import { looseIcon, moduleIcon } from './icon-subject';

const SVG = '<svg></svg>';
const SCRIPTED = '<svg><script/></svg>';

it("is a module's own file, under the name the module has", () => {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-icon-subject-'));
  const subject = moduleIcon({ dir, manifest: manifestOf({ description: 'Beside each film' }) });

  const before = subject.read();
  subject.write(SVG);

  expect(subject).toMatchObject({
    id: 'tv.acme.notes',
    name: 'Notes',
    tagline: 'Beside each film',
  });
  expect(before).toBeNull();
  expect(subject.read()).toBe(SVG);
  expect(readIconFile(dir)).toBe(SVG);
});

it('leaves the line under the name empty for a module that does not describe itself', () => {
  const subject = moduleIcon({
    dir: '/modules/notes',
    manifest: manifestOf({ description: null }),
  });

  expect(subject.tagline).toBe('');
});

it('holds an icon with no module for as long as the studio is open', () => {
  const subject = looseIcon();

  const before = subject.read();
  subject.write(SVG);

  expect(subject).toMatchObject({ id: null, name: 'New icon', tagline: '' });
  expect(before).toBeNull();
  expect(subject.read()).toBe(SVG);
  expect(looseIcon().read()).toBeNull();
});

it('holds nothing a registry would refuse', () => {
  const subject = looseIcon();
  subject.write(SVG);

  expect(() => subject.write(SCRIPTED)).toThrow('a script or a picture from elsewhere');
  expect(subject.read()).toBe(SVG);
});
