import { afterEach, describe, expect, it } from 'vitest';
import { TempRoot } from '../temp-root.fixture';
import { shipMessageKeys } from './message-keys';

const repo = new TempRoot();

const KEYS = 'core/src/locales/messages.d.ts';
const ENTRY = 'types/src/i18n/i18n.d.ts';
const REFERENCE = '/// <reference path="../locales/messages.d.ts" />\n';

const ship = () => shipMessageKeys(repo.at('core'), repo.at('types'));

afterEach(() => repo.empty());

describe('shipMessageKeys', () => {
  it('copies the keys beside the declarations and puts the reference back', () => {
    repo.write({ [KEYS]: 'declare keys', [ENTRY]: 'export declare const t: unknown;\n' });

    ship();

    expect(repo.read('types/src/locales/messages.d.ts')).toBe('declare keys');
    expect(repo.read(ENTRY)).toBe(`${REFERENCE}export declare const t: unknown;\n`);
  });

  it('leaves a declaration that already has the reference alone', () => {
    repo.write({ [KEYS]: 'declare keys', [ENTRY]: `${REFERENCE}export {};\n` });

    ship();

    expect(repo.read(ENTRY)).toBe(`${REFERENCE}export {};\n`);
  });

  it('says which command writes the keys when they are missing', () => {
    expect(ship).toThrow('is missing: run `bun run i18n types` before staging the SDK');
  });
});
