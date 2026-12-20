import { createWriteStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { createVitest, type TestSpecification, type Vitest } from 'vitest/node';
import { importersAbove, type ModuleGraph, nearestTests } from './nearest-tests.ts';
import { failures, packageOf } from './outcome.ts';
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
  packages: Map<string, string>;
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
    silent: true,
    maxWorkers: workers,
    bail: 1,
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
    .flatMap((importer) => (importer.file === null ? [] : [importer.file]));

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
  const output = failures(await engine.vitest.runTestSpecifications(specs, false), specs);
  return { failed: output !== '', seconds: (performance.now() - started) / 1000, output };
}

async function packageRun(engine: Engine, dir: string): Promise<string> {
  const known = engine.packages.get(dir);
  if (known !== undefined) {
    return known;
  }
  const specs = await engine.vitest.globTestSpecifications([`${dir}/`]);
  specs.forEach((spec) => engine.tests.add(spec.moduleId));
  const output = failures(await engine.vitest.runTestSpecifications(specs, false), specs);
  engine.packages.set(dir, output);
  return output;
}

async function select(engine: Engine, file: string): Promise<Selected> {
  const failure = await packageRun(engine, packageOf(engine.root, file));
  if (failure !== '') {
    return { tests: [], passed: false, seconds: 0, output: failure };
  }
  const tests = nearestTests(graphOf(engine), file);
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

async function run(engine: Engine, request: RunRequest): Promise<Ran> {
  serveSource(engine, request.file, request.text);
  try {
    const ran = await runFiles(engine, request.tests);
    return { failed: ran.failed, seconds: ran.seconds };
  } finally {
    serveSource(engine, request.file, null);
  }
}

const answer = (engine: Engine, request: Request) =>
  request.op === 'select' ? select(engine, request.file) : run(engine, request);

export interface ServeOptions {
  root: string;
  workers: number;
  responses: number;
}

/**
 * Answers the mutation bridge's requests, one JSON line each on stdin, with
 * one JSON line each on the `responses` file descriptor, from one Vitest that
 * stays warm between mutants. A mutant never touches the disk.
 */
export async function serve({ root, workers, responses: fd }: ServeOptions): Promise<void> {
  const source = overrideSource();
  const engine: Engine = {
    vitest: await startVitest(root, workers),
    source,
    root,
    packages: new Map(),
    tests: new Set(),
    specs: new Map(),
  };
  const responses = createWriteStream('', { fd });
  for await (const line of createInterface({ input: process.stdin })) {
    responses.write(`${JSON.stringify(await answer(engine, parseRequest(line)))}\n`);
  }
  source.restore();
  await engine.vitest.close();
}
