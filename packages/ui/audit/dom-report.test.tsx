// Not a gate: writes packages/ui/.dom, which `bun run kit:dom` prints.

import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { cleanup } from '@testing-library/react';
import { it } from 'vitest';
import { digest, report, tree } from './report';
import { found, measureKit, mount, viewsOf } from './views';

const OUT = resolve(process.cwd(), 'packages/ui/.dom');

const only = (process.env.KROMA_DOM_ONLY ?? '')
  .split(',')
  .map((name) => name.trim())
  .filter(Boolean);
const wanted = Boolean(process.env.KROMA_DOM);

it.skipIf(!wanted)(
  'measures the kit and writes the worklist',
  () => {
    const measured = measureKit(only);

    if (existsSync(OUT)) {
      rmSync(OUT, { recursive: true });
    }
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, 'report.md'), report(measured));
    writeFileSync(join(OUT, 'digest.txt'), digest(measured));

    if (!process.env.KROMA_DOM_TREE && only.length === 0) {
      return;
    }

    const trees: string[] = [];
    for (const [, story] of found()) {
      if (only.length > 0 && !only.some((name) => `${story.name} ${story.id}`.includes(name))) {
        continue;
      }
      for (const [view] of viewsOf(story)) {
        try {
          trees.push(`${story.id}/${view}\n${tree(mount(story, view))}`);
        } catch {
          // The report already names a view that no longer renders.
        }
        cleanup();
      }
    }
    writeFileSync(join(OUT, 'tree.txt'), trees.join('\n\n'));
  },
  300_000,
);
