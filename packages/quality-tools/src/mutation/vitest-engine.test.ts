import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { PassThrough } from 'node:stream';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { root } from '../root';
import { serve } from './vitest-engine';

const PACKAGE = '{ "private": true, "type": "module" }\n';

const testOf = (module: string, name: string, check: string) =>
  `import { expect, it } from 'vitest';\nimport { ${name} } from './${module}';\n\nit('${name}', () => {\n  ${check};\n});\n`;

const FLAKY = `import { existsSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { flaky } from './flaky';

const mark = new URL('./ran-once', import.meta.url);

it('flaky', () => {
  const first = !existsSync(mark);
  writeFileSync(mark, '');
  expect(first ? 0 : flaky).toBe(1);
});
`;

const COUNTED = `import { appendFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { one } from './one';
import { two } from './two';

it('counted', () => {
  appendFileSync(new URL('./runs', import.meta.url), 'ran\\n');
  expect(one + two).toBe(3);
});
`;

const NOISY = `import { expect, it } from 'vitest';
import { noisy } from './noisy';

it('noisy', async () => {
  setTimeout(() => {
    throw new Error('late');
  }, 0);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(noisy).toBe(1);
});
`;

const FIXTURE: Record<string, string> = {
  'package.json': PACKAGE,
  'vitest.config.mjs': 'export default {};\n',
  'math/package.json': PACKAGE,
  'math/add.ts': 'export const add = (a: number, b: number) => a + b;\n',
  'math/double.ts':
    "import { add } from './add';\n\nexport const double = (n: number) => add(n, n);\n",
  'math/add.test.ts': testOf('add', 'add', 'expect(add(2, 3)).toBe(5)'),
  'math/double.test.ts': testOf('double', 'double', 'expect(double(2)).toBe(4)'),
  'broken/package.json': PACKAGE,
  'broken/flag.ts': 'export const flag = 1;\n',
  'broken/flag.test.ts': testOf('flag', 'flag', 'expect(flag).toBe(2)'),
  'broken/other.ts': 'export const other = 1;\n',
  'broken/other.test.ts': testOf('other', 'other', 'expect(other).toBe(1)'),
  'broken/flaky.ts': 'export const flaky = 1;\n',
  'broken/flaky.test.ts': FLAKY,
  'counted/package.json': PACKAGE,
  'counted/one.ts': 'export const one = 1;\n',
  'counted/two.ts': 'export const two = 2;\n',
  'counted/counted.test.ts': COUNTED,
  'noisy/package.json': PACKAGE,
  'noisy/noisy.ts': 'export const noisy = 1;\n',
  'noisy/noisy.test.ts': NOISY,
};

const SUBTRACTS = 'export const add = (a: number, b: number) => a - b;\n';
const SWAPPED = 'export const add = (a: number, b: number) => b + a;\n';

function writeFixture(): string {
  mkdirSync(join(root, 'target'), { recursive: true });
  const dir = realpathSync(mkdtempSync(join(root, 'target', 'vitest-engine-')));
  for (const [file, text] of Object.entries(FIXTURE)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
  return dir;
}

interface Connection {
  ask: (request: object) => Promise<unknown>;
  done: Promise<void>;
  end: () => void;
}

function connect(dir: string): Connection {
  const input = new PassThrough();
  const output = new PassThrough();
  const answers = createInterface({ input: output })[Symbol.asyncIterator]();
  const done = serve({ root: dir, workers: 1, input, output });
  const ask = async (request: object): Promise<unknown> => {
    input.write(`${JSON.stringify(request)}\n`);
    const answer = await answers.next();
    return JSON.parse(String(answer.value));
  };
  return { ask, done, end: () => input.end() };
}

describe('serve', { timeout: 60_000 }, () => {
  let dir = '';
  let engine: Connection;
  const at = (file: string) => join(dir, file);

  beforeAll(() => {
    dir = writeFixture();
    engine = connect(dir);
  });

  afterAll(async () => {
    engine.end();
    await engine.done;
    rmSync(dir, { recursive: true, force: true });
  });

  it("picks the tests that reach a file, nearest first, and times them from their package's run", async () => {
    const started = performance.now();
    const selected = await engine.ask({ op: 'select', file: at('math/add.ts') });
    const wall = (performance.now() - started) / 1000;

    expect(selected).toMatchObject({
      tests: [at('math/add.test.ts'), at('math/double.test.ts')],
      passed: true,
      output: '',
      seconds: expect.toSatisfy((seconds: number) => seconds > 0 && seconds <= wall),
    });
  });

  it('kills a mutant through a test that reaches it only through an importer', async () => {
    await engine.ask({ op: 'select', file: at('math/add.ts') });

    const started = performance.now();
    const ran = await engine.ask({
      op: 'run',
      file: at('math/add.ts'),
      text: SUBTRACTS,
      tests: [at('math/double.test.ts')],
    });
    const wall = (performance.now() - started) / 1000;

    expect(ran).toMatchObject({
      failed: true,
      seconds: expect.toSatisfy((seconds: number) => seconds > 0 && seconds <= wall),
    });
  });

  it('lets an equivalent mutant survive and serves the disk again after a mutant', async () => {
    const file = at('math/add.ts');
    const tests = [at('math/add.test.ts'), at('math/double.test.ts')];
    await engine.ask({ op: 'select', file });

    const outcomes = [
      await engine.ask({ op: 'run', file, text: SWAPPED, tests }),
      await engine.ask({ op: 'run', file, text: SUBTRACTS, tests }),
      await engine.ask({ op: 'run', file, text: null, tests }),
    ];

    expect(outcomes).toMatchObject([{ failed: false }, { failed: true }, { failed: false }]);
  });

  it('leaves out a test file that fails twice and keeps the rest of its package', async () => {
    const kept = await engine.ask({ op: 'select', file: at('broken/other.ts') });
    const alone = await engine.ask({ op: 'select', file: at('broken/flag.ts') });

    expect(kept).toMatchObject({ tests: [at('broken/other.test.ts')], passed: true, output: '' });
    expect(alone).toMatchObject({ tests: [], passed: true, output: '' });
  });

  it('keeps a test file that passes when it runs again on its own', async () => {
    const selected = await engine.ask({ op: 'select', file: at('broken/flaky.ts') });

    expect(selected).toMatchObject({ tests: [at('broken/flaky.test.ts')], passed: true });
  });

  it("runs a package's tests once for all of its files", async () => {
    const one = await engine.ask({ op: 'select', file: at('counted/one.ts') });
    const two = await engine.ask({ op: 'select', file: at('counted/two.ts') });

    expect([one, two]).toMatchObject([
      { tests: [at('counted/counted.test.ts')], passed: true },
      { tests: [at('counted/counted.test.ts')], passed: true },
    ]);
    expect(readFileSync(at('counted/runs'), 'utf8')).toBe('ran\n');
  });

  it("runs the baseline again when the package's run ended with an unhandled error", async () => {
    const selected = await engine.ask({ op: 'select', file: at('noisy/noisy.ts') });

    expect(selected).toMatchObject({
      tests: [at('noisy/noisy.test.ts')],
      passed: false,
      output: 'an unhandled error',
    });
  });
});
