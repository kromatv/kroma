import { shapeOf } from '@kromatv/ui/vite/module-shape';
import { describe, expect, it } from 'vitest';
import { originOf, type SourceIo } from './origin';

function disk(files: Record<string, string>): SourceIo {
  return {
    shape: (file) => (file in files ? shapeOf(files[file] ?? '', file) : null),
    resolve: async (specifier) => (specifier in files ? specifier : null),
  };
}

const BUTTON = 'export const Button = () => null;';

describe('originOf', () => {
  it('follows a name through every file that only passes it on', async () => {
    const io = disk({
      'kit.ts': "export * from 'text.ts'; export * from 'atoms.ts'; export type { T } from 't.ts';",
      'atoms.ts': "import { Button } from 'button.tsx'; export { Button as Press };",
      'button.tsx': BUTTON,
      'text.ts': 'export const Text = () => null;',
    });

    const origin = await originOf(io, { file: 'kit.ts', name: 'Press' });

    expect(origin).toEqual({
      file: 'button.tsx',
      name: 'Button',
      through: ['kit.ts', 'atoms.ts'],
    });
  });

  it('stays at a file that declares or runs something of its own', async () => {
    const io = disk({
      'named.ts': "export { Button } from 'button.tsx'; const COLUMN = 3;",
      'whole.ts': "export * from 'button.tsx'; register();",
      'button.tsx': BUTTON,
    });

    const [named, whole] = await Promise.all([
      originOf(io, { file: 'named.ts', name: 'Button' }),
      originOf(io, { file: 'whole.ts', name: 'Button' }),
    ]);

    expect(named).toEqual({ file: 'named.ts', name: 'Button', through: [] });
    expect(whole).toEqual({ file: 'whole.ts', name: 'Button', through: [] });
  });

  it('stays at the last file of ours when the name comes from a package', async () => {
    const io = disk({ 'kit.ts': "export { z } from 'zod';" });

    const origin = await originOf(io, { file: 'kit.ts', name: 'z' });

    expect(origin).toEqual({ file: 'kit.ts', name: 'z', through: [] });
  });

  it('knows nothing of a name nobody exports, or of a file that is not ours', async () => {
    const io = disk({ 'kit.ts': "export * from 'zod'; export * from 'button.tsx';" });

    const [missing, foreign] = await Promise.all([
      originOf(io, { file: 'kit.ts', name: 'Text' }),
      originOf(io, { file: 'zod', name: 'z' }),
    ]);

    expect(missing).toBeNull();
    expect(foreign).toBeNull();
  });
});
