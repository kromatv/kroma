import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { createVitest, type TestSpecification, type Vitest } from 'vitest/node';
import { importersAbove, type ModuleGraph, nearestTests } from './nearest-tests.ts';
import { failedModules, failures, packageOf, passingSeconds, secondsFor } from './outcome.ts';
import {
  parseRequest,
  type Ran,
  type Request,
  type RunRequest,
  type Selected,
} from './protocol.ts';
import { overrideSource, type SourceOverride } from './source-override.ts';

interface Engine {
  vitest: Vitest;
  source: SourceOverride;
  root: string;
  packages: Set<string>;
  broken: Set<string>;
  seconds: Map<string, number>;
  tests: Set<string>;
  specs: Map<string, TestSpecification[]>;
}

interface Timed {
  failed: boolean;
  seconds: number;
  output: string;
}

const startVitest = (root: string, workers: number) =>
  createVitest({
    root,
    watch: false,
    reporters: [],
    maxWorkers: workers,
    fsModuleCache: false,
    coverage: { enabled: false },
  });

const modulesOf = (vitest: Vitest, file: string) =>
  vitest.projects.flatMap((project) =>
    Object.values(project.vite.environments).flatMap((environment) =>
      Array.from(environment.moduleGraph.getModulesByFile(file) ?? []),
    ),
  );

const importersOf = (vitest: Vitest, file: string) =>
  modulesOf(vitest, file)
    .flatMap((module) => Array.from(module.importers))
    .map((importer) => importer.file)
    .filter((importer) => importer !== null);

const graphOf = (engine: Engine): ModuleGraph => ({
  importersOf: (file) => importersOf(engine.vitest, file),
  isTest: (file) => engine.tests.has(file),
});

async function specsFor(engine: Engine, files: readonly string[]): Promise<TestSpecification[]> {
  const key = files.join('\n');
  const known = engine.specs.get(key);
  if (known !== undefined) {
    return known;
  }
  const wanted = new Set(files);
  const found = await engine.vitest.globTestSpecifications([...files]);
  const specs = found.filter((spec) => wanted.has(spec.moduleId));
  engine.specs.set(key, specs);
  return specs;
}

async function runFiles(engine: Engine, files: readonly string[]): Promise<Timed> {
  const started = performance.now();
  const specs = await specsFor(engine, files);
  const output = failures(await engine.vitest.runTestSpecifications(specs), specs);
  return { failed: output !== '', seconds: (performance.now() - started) / 1000, output };
}

async function failing(engine: Engine, specs: TestSpecification[]): Promise<TestSpecification[]> {
  const result = await engine.vitest.runTestSpecifications(specs);
  for (const [test, seconds] of passingSeconds(result, specs)) {
    engine.seconds.set(test, seconds);
  }
  const failed = new Set(failedModules(result, specs));
  return specs.filter((spec) => failed.has(spec.moduleId));
}

async function runPackage(engine: Engine, dir: string): Promise<void> {
  if (engine.packages.has(dir)) {
    return;
  }
  const specs = await engine.vitest.globTestSpecifications([`${dir}/`]);
  specs.forEach((spec) => engine.tests.add(spec.moduleId));
  const again = await failing(engine, await failing(engine, specs));
  again.forEach((spec) => engine.broken.add(spec.moduleId));
  engine.packages.add(dir);
}

async function select(engine: Engine, file: string): Promise<Selected> {
  await runPackage(engine, packageOf(engine.root, file));
  const tests = nearestTests(graphOf(engine), file).filter((test) => !engine.broken.has(test));
  const seconds = secondsFor(engine.seconds, tests);
  if (seconds !== undefined) {
    return { tests, passed: true, seconds, output: '' };
  }
  const baseline = await runFiles(engine, tests);
  return { tests, passed: !baseline.failed, seconds: baseline.seconds, output: baseline.output };
}

function serveSource(engine: Engine, file: string, text: string | null): void {
  engine.source.set(file, text);
  engine.vitest.invalidateFile(file);
  for (const stale of [file, ...importersAbove(graphOf(engine), file)]) {
    engine.vitest.watcher.invalidates.add(stale);
  }
}

const stopAtFailures = (vitest: Vitest, count: number) => {
  for (const project of vitest.projects) {
    project.config.bail = count;
  }
};

async function run(engine: Engine, request: RunRequest): Promise<Ran> {
  serveSource(engine, request.file, request.text);
  stopAtFailures(engine.vitest, 1);
  try {
    const ran = await runFiles(engine, request.tests);
    return { failed: ran.failed, seconds: ran.seconds };
  } finally {
    stopAtFailures(engine.vitest, 0);
    serveSource(engine, request.file, null);
  }
}

const answer = (engine: Engine, request: Request) =>
  request.op === 'select' ? select(engine, request.file) : run(engine, request);

export interface ServeOptions {
  root: string;
  workers: number;
  input: Readable;
  output: Writable;
}

/**
 * Answers the mutation bridge's requests, one JSON line each read from
 * `input`, with one JSON line each written to `output`, from one Vitest that
 * stays warm between mutants. A mutant never touches the disk.
 */
export async function serve({ root, workers, input, output }: ServeOptions): Promise<void> {
  const source = overrideSource();
  const engine: Engine = {
    vitest: await startVitest(root, workers),
    source,
    root,
    packages: new Set(),
    broken: new Set(),
    seconds: new Map(),
    tests: new Set(),
    specs: new Map(),
  };
  try {
    for await (const line of createInterface({ input })) {
      output.write(`${JSON.stringify(await answer(engine, parseRequest(line)))}\n`);
    }
  } finally {
    source.restore();
    await engine.vitest.close();
  }
}
