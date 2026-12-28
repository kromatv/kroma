import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const APP = fileURLToPath(new URL('../..', import.meta.url));

const FRAME = /<(?:SheetModal|PlayerPanel)\b/;

const WAY_OUT = /<(?:SheetTitle|SheetClose|CastDeviceList)\b/;

const PAGES_OF_ITS_OWN = ['player/track-sheet.component.tsx'];

const read = (file: string) => readFileSync(join(APP, file), 'utf8');

function screens(): string[] {
  return readdirSync(APP, { recursive: true, encoding: 'utf8' }).filter(
    (file) => file.endsWith('.tsx') && !/\.(?:test|fixture)\./.test(file),
  );
}

describe('the sheets of the phone', () => {
  it('each have a title, which closes them where they do not slide', () => {
    const framed = screens().filter((file) => FRAME.test(read(file)));

    const shut = framed.filter((file) => !WAY_OUT.test(read(file)));

    expect(framed.length).toBeGreaterThan(5);
    expect(shut).toEqual(PAGES_OF_ITS_OWN);
  });
});
