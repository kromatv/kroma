import { beforeEach, describe, expect, it } from 'vitest';
import { TempRoot } from '../../temp-root.fixture';
import { exportedNames } from './exported-names';

const repo = new TempRoot();

beforeEach(() => repo.empty());

const namesOf = (text: string) => {
  repo.write({ 'index.d.ts': text });
  return Object.fromEntries(
    [...exportedNames(repo.at('index.d.ts'))].map(([name, { type }]) => [
      name,
      type ? 'type' : 'value',
    ]),
  );
};

describe('exportedNames', () => {
  it('reads what a file declares, and which of it is a type alone', () => {
    const names = namesOf(
      [
        'export declare const SIZE = 12;',
        'export declare function useSize(): number;',
        'export declare abstract class Store {}',
        'export declare enum Side {}',
        'export interface Box {}',
        'export type Width = number;',
        'declare const hidden: string;',
      ].join('\n'),
    );

    expect(names).toEqual({
      SIZE: 'value',
      useSize: 'value',
      Store: 'value',
      Side: 'value',
      Box: 'type',
      Width: 'type',
    });
  });

  it('reads a list by the names others import', () => {
    const names = namesOf(
      [
        "export { Card, type CardProps, inner as Outer } from './card';",
        "export type { Theme,\n  Mode } from './theme';",
        'export {};',
      ].join('\n'),
    );

    expect(names).toEqual({
      Card: 'value',
      CardProps: 'type',
      Outer: 'value',
      Theme: 'type',
      Mode: 'type',
    });
  });

  it('follows a star to a file, to a folder and past an extension', () => {
    repo.write({
      'card.d.ts': 'export declare const Card: string;',
      'theme/index.d.ts': "export * from './mode.ts';",
      'theme/mode.d.ts': 'export type Mode = string;',
    });

    const names = namesOf("export * from './card';\nexport * from './theme';");

    expect(names).toEqual({ Card: 'value', Mode: 'type' });
  });

  it('refuses a star that leads to no declaration', () => {
    expect(() => namesOf("export * from './missing';")).toThrow(
      /index\.d\.ts re-exports \.\/missing/,
    );
  });
});
