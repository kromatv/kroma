import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { inlineScript } from './inline-script';

let dir = '';

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-inline-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

it('puts a script and what it imports in one text, and leaves a name nothing declares alone', async () => {
  writeFileSync(join(dir, 'greeting.ts'), "export const greeting: string = 'hello';");
  writeFileSync(
    join(dir, 'open.ts'),
    "import { greeting } from './greeting';\ndeclare const PAGE: string;\ndocument.title = greeting + PAGE;",
  );

  const text = await inlineScript(join(dir, 'open.ts'));

  expect(text).toMatch(/document\.title="?\w+"?\+PAGE/);
  expect(text).toContain('hello');
  expect(text).not.toContain('import');
});
