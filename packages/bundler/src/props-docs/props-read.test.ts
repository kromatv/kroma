import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { claimedByParts } from './namespace';
import { ownDeclaration, type PropDocs, readPropDocs } from './props-read';

const UI = '/repo/packages/ui/src/components';

describe('ownDeclaration', () => {
  it('keeps a prop the kit declares, wherever in the kit that is', () => {
    expect(ownDeclaration(`${UI}/atoms/text-field/text-field.tsx`)).toBe(true);
    expect(ownDeclaration('/repo/packages/ui/src/core/shorthands.ts')).toBe(true);
    expect(ownDeclaration('/repo/packages/ui/src/lib/field/field-shell.ts')).toBe(true);
  });

  it('drops one reached by extending a platform type', () => {
    expect(ownDeclaration('/repo/node_modules/react-native-tvos/types/public/ViewProps.d.ts')).toBe(
      false,
    );
    expect(ownDeclaration('/repo/node_modules/@types/react/index.d.ts')).toBe(false);
    expect(
      ownDeclaration('/repo/node_modules/.bun/react-native@0.0.0/node_modules/x/index.d.ts'),
    ).toBe(false);
  });

  it('is not fooled by a path that merely mentions the word', () => {
    expect(ownDeclaration(`${UI}/molecules/node_modules_probe.tsx`)).toBe(true);
  });
});

describe('claimedByParts', () => {
  it('claims the flat name each part is written as', () => {
    const claimed = claimedByParts([
      { name: 'Field', parts: [{ name: 'Root' }, { name: 'Input' }, { name: 'Textarea' }] },
      { name: 'Dialog', parts: [{ name: 'Root' }, { name: 'Actions' }] },
    ]);
    expect([...claimed].sort()).toEqual([
      'DialogActions',
      'DialogRoot',
      'FieldInput',
      'FieldRoot',
      'FieldTextarea',
    ]);
  });

  it('claims nothing for a part whose component has a name of its own', () => {
    const claimed = claimedByParts([{ name: 'ListRow', parts: [{ name: 'Group' }] }]);
    expect(claimed.has('ListGroup')).toBe(false);
    expect(claimed.has('ListRowGroup')).toBe(true);
  });

  it('claims nothing at all without a namespace', () => {
    expect(claimedByParts([]).size).toBe(0);
  });
});

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    strict: true,
    target: 'ES2022',
    module: 'ESNext',
    moduleResolution: 'bundler',
    noEmit: true,
    types: [],
  },
  include: ['src'],
});

const PLATFORM = `
export interface PlatformProps {
  onPointerEnterCapture?: () => void;
}
`;

const CHIP = `
import type { PlatformProps } from 'fake-native';

type Tone = 'plain' | 'accent';

export interface ChipProps extends PlatformProps {
  /** The words on the chip. */
  label: string;
  /**
   * How loud it is.
   * @default 'plain'
   */
  tone?: Tone;
  count: number;
}

export const Chip = (props: ChipProps) => props.label;
`;

const FIELD = `
interface FieldRootProps {
  label: string;
}
const FieldRoot = (props: FieldRootProps) => props.label;

interface FieldInputProps {
  placeholder?: string;
}
const FieldInput = (props: FieldInputProps) => props.placeholder;

const FieldRule = () => null;
const FieldSizes = [8, 12];

export const Field = {
  Root: FieldRoot,
  Input: FieldInput,
  Rule: FieldRule,
  Sizes: FieldSizes,
};
`;

const EMPTY = `
export interface NothingProps {}
export const Nothing = (props: NothingProps) => props;
`;

const NOT_COMPONENTS = `
const SURFACE_LABEL = { bg: 'Page', surface1: 'Card' };
const Sizes = { Small: 12, Large: 20 };
const Pair = { Root: 1 }, Other = { Root: 2 };
const Spread = { ...Sizes, Root: Pair };
export interface Props { anonymous: string }
export const tables = [SURFACE_LABEL, Sizes, Pair, Other, Spread];
`;

const ODD = `
export interface OddProps {
  key?: string;
  label;
}
export const Odd = (props: OddProps) => props.label;
`;

let docs: PropDocs = {};

beforeAll(async () => {
  const project = mkdtempSync(join(tmpdir(), 'kroma-props-read-'));
  const dependency = join(project, 'node_modules', 'fake-native');
  mkdirSync(join(project, 'src'));
  mkdirSync(dependency, { recursive: true });
  writeFileSync(join(project, 'tsconfig.json'), TSCONFIG);
  writeFileSync(
    join(dependency, 'package.json'),
    JSON.stringify({ name: 'fake-native', version: '1.0.0', types: 'index.d.ts' }),
  );
  writeFileSync(join(dependency, 'index.d.ts'), PLATFORM);
  writeFileSync(join(project, 'src', 'chip.ts'), CHIP);
  writeFileSync(join(project, 'src', 'field.ts'), FIELD);
  writeFileSync(join(project, 'src', 'nothing.ts'), EMPTY);
  writeFileSync(join(project, 'src', 'not-components.ts'), NOT_COMPONENTS);
  writeFileSync(join(project, 'src', 'odd.ts'), ODD);
  docs = await readPropDocs(join(project, 'tsconfig.json'), (file) => file.includes('/src/'));
}, 60_000);

describe('readPropDocs', () => {
  it('names a component after its `*Props` interface', () => {
    expect(Object.keys(docs)).toContain('Chip');
  });

  it('reads a prop as it was WRITTEN, not as the checker resolves it', () => {
    const tone = docs.Chip?.find((prop) => prop.name === 'tone');
    expect(tone).toMatchObject({ type: 'Tone', optional: true });
  });

  it('carries the prop’s own sentence, and drops the tag lines under it', () => {
    expect(docs.Chip?.find((prop) => prop.name === 'label')?.docs).toBe('The words on the chip.');
    expect(docs.Chip?.find((prop) => prop.name === 'tone')?.docs).toBe('How loud it is.');
  });

  it('marks a required prop required', () => {
    expect(docs.Chip?.find((prop) => prop.name === 'count')).toMatchObject({
      type: 'number',
      optional: false,
    });
  });

  it('leaves out a prop reached by extending a file the scan does not own', () => {
    expect(docs.Chip?.map((prop) => prop.name)).not.toContain('onPointerEnterCapture');
  });

  it('documents a compound component by its parts', () => {
    expect(docs['Field.Root']?.map((prop) => prop.name)).toEqual(['label']);
    expect(docs['Field.Input']?.map((prop) => prop.name)).toEqual(['placeholder']);
  });

  it('leaves out a part that takes no props, and one that is no component', () => {
    expect(Object.keys(docs).filter((name) => name.startsWith('Field.'))).toHaveLength(2);
  });

  it('drops the flat entry a part already claims', () => {
    expect(docs).not.toHaveProperty('FieldRoot');
    expect(docs).not.toHaveProperty('FieldInput');
  });

  it('leaves out a component whose props document nothing', () => {
    expect(docs).not.toHaveProperty('Nothing');
  });

  it('reads a lookup table as the lookup table it is', () => {
    expect(Object.keys(docs)).not.toContain('SURFACE_LABEL');
    expect(Object.keys(docs)).not.toContain('Sizes');
    expect(Object.keys(docs)).not.toContain('Pair');
    expect(Object.keys(docs)).not.toContain('Other');
  });

  it('names nothing after a bare `Props` interface', () => {
    expect(Object.keys(docs)).not.toContain('');
  });

  it('reads an object that spreads another as a lookup table too', () => {
    expect(Object.keys(docs)).not.toContain('Spread');
  });

  it('leaves out `key`, which React owns and no panel needs', () => {
    expect(docs.Odd?.map((prop) => prop.name)).toEqual(['label']);
  });

  it('says `unknown` for a prop written without a type', () => {
    expect(docs.Odd?.find((prop) => prop.name === 'label')?.type).toBe('unknown');
  });

  it('names the project it could not open rather than reporting no props at all', async () => {
    const empty = mkdtempSync(join(tmpdir(), 'kroma-props-none-'));
    await expect(readPropDocs(join(empty, 'tsconfig.json'), () => true)).rejects.toThrow(
      'could not open',
    );
  });
});
