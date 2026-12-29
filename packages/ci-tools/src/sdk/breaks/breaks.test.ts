import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { root } from '../../root';
import { breaksBetween } from './breaks';
import { type Declared, UnpackedSdks } from './unpacked-sdk.fixture';

const run = promisify(execFile);
const TSC = join(root, 'node_modules/typescript/bin/tsc');

async function compile(dir: string) {
  const compiled = run('node', [TSC, '--project', dir, '--pretty', 'false']);
  const { stdout } = await compiled.catch((refused: { stdout: string }) => refused);
  return { stdout: { toString: () => stdout } };
}

vi.mock('bun', () => ({
  $: (_: TemplateStringsArray, dir: string) => ({
    cwd: () => ({ nothrow: () => ({ quiet: () => compile(dir) }) }),
  }),
}));

const sdks = new UnpackedSdks();

beforeEach(() => sdks.empty());

async function lost(before: Declared, after: Declared): Promise<string[]> {
  const released = sdks.unpack('released', before);
  const now = sdks.unpack('now', after);
  const breaks = await breaksBetween({ released, now }, sdks.path);
  return breaks.map(({ entry, name, about, says }) =>
    [entry, name, about.join('+'), says].join(' | '),
  );
}

const card = (props: string) =>
  `export declare const Card: { Root: (props: { ${props} }) => string };`;

const chipIn = (tones: string): Declared => ({
  kit: "import type { Tone } from '#ui/tone';\nexport declare function Chip(props: { tone?: Tone }): string;",
  files: { 'types/ui/src/tone.d.ts': `export type Tone = ${tones};` },
});

const sized = (sizes: string): Declared => ({
  kit: "export * from './parts/chip';",
  core: `export type Size = ${sizes};`,
  files: {
    'types/ui/src/parts/chip.d.ts':
      "import type { Size } from '@kromatv/core';\nexport declare function Chip(props: { size?: Size }): string;",
  },
});

const picksIcons = (names: string): Declared => ({
  kit: [
    "import type { IconName } from './lib/icons/glyphs';",
    'interface Row { icon?: IconName }',
    'export declare function Menu(props: { rows: Row[]; onPick: (row: Row) => void }): string;',
  ].join('\n'),
  files: {
    'types/ui/src/lib/icons/glyphs.d.ts': [
      `type IconExport = ${names};`,
      'type IconName = IconExport extends `Icon${infer Rest}` ? Lowercase<Rest> : never;',
      'export type { IconName };',
    ].join('\n'),
  },
});

describe('breaksBetween', () => {
  it('finds nothing between an SDK and itself', async () => {
    const same: Declared = {
      kit: [
        card("tone?: 'red'; [data: `data-${string}`]: string"),
        'export declare const sizes: Record<string, number>;',
        'export declare const Icon: any;',
        "export declare const NAME: 'kit';",
        'export declare function useAny(value: any): void;',
        'export declare function useMaybe(value: string | null): void;',
        "export type Tone = 'red';",
      ].join('\n'),
      sdk: 'export declare class Registry { private kept: string; add(id: string): void }',
    };

    expect(await lost(same, same)).toEqual([]);
  });

  it('finds a name that is gone, once, from any entry', async () => {
    const found = await lost(
      {
        kit: 'export declare function Chip(props: { label: string }): string;',
        core: 'export type Genre = string;\nexport declare const isPin: boolean;',
      },
      { core: 'export declare const isPin: boolean;' },
    );

    expect(found).toEqual([
      '@kromatv/ui/kit | Chip | Chip | is gone',
      '@kromatv/core | Genre | Genre | is gone',
    ]);
  });

  it('finds a prop and a part that are no longer there', async () => {
    const found = await lost(
      {
        kit: [
          'export declare const Card: {',
          '  Root: (props: { gap?: number; label: string }) => string;',
          '  Title: () => string;',
          '};',
          'export declare function Chip(props: { states?: object }): string;',
        ].join('\n'),
      },
      { kit: `${card('label: string')}\nexport declare function Chip(props: {}): string;` },
    );

    expect(found).toEqual([
      '@kromatv/ui/kit | Card | Title | no longer taken',
      '@kromatv/ui/kit | Chip | states | no longer taken',
    ]);
  });

  it('finds a value that is no longer taken, whatever file states it', async () => {
    const found = await lost(chipIn("'red' | 'blue'"), chipIn("'red'"));

    expect(found).toEqual([
      `@kromatv/ui/kit | Chip | tone | Type '"blue"' is not assignable to type '"red"'.`,
    ]);
  });

  it('lets an icon come, even in what a part hands back to the page', async () => {
    const found = await lost(picksIcons("'IconHome'"), picksIcons("'IconHome' | 'IconFlame'"));

    expect(found).toEqual([]);
  });

  it('finds an icon that is gone', async () => {
    const found = await lost(picksIcons("'IconHome' | 'IconFlame'"), picksIcons("'IconHome'"));

    expect(found).toEqual([
      `@kromatv/ui/kit | Menu | icon | Type '"flame"' is not assignable to type '"home"'.`,
    ]);
  });

  it('reads each SDK with its own packages, however deep the file that names one', async () => {
    const found = await lost(sized("'small' | 'large'"), sized("'small'"));

    expect(found).toEqual([
      `@kromatv/ui/kit | Chip | size | Type '"large"' is not assignable to type '"small"'.`,
    ]);
  });

  it('finds what a call must now give, and says nothing of what it answers', async () => {
    const found = await lost(
      { sdk: 'export declare function useStore(name: string): string;' },
      { sdk: 'export declare function useStore(name: number): boolean;' },
    );

    expect(found).toEqual([
      "@kromatv/module-sdk | useStore | useStore | Type 'string' is not assignable to type 'number'.",
    ]);
  });

  it('lets a part take more, and a package other than those two change a shape', async () => {
    const found = await lost(
      {
        kit: card('label: string'),
        core: 'export declare function hue(name: string): string;',
      },
      {
        kit: card('label: string | number; gap?: number'),
        core: 'export declare function hue(name: number): string;',
      },
    );

    expect(found).toEqual([]);
  });

  it('does not ask about what the module SDK exports for the host', async () => {
    const found = await lost(
      { sdk: 'export declare function settleModules(name: string): string;' },
      { sdk: 'export declare function settleModules(name: number): string;' },
    );

    expect(found).toEqual([]);
  });
});
