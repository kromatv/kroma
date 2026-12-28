import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { z } from 'zod';
import { element } from '../design/markup.ts';
import type { TablerIcons } from './tabler';

const Nodes = z.record(
  z.string(),
  z.array(z.tuple([z.literal('path'), z.record(z.string(), z.string())])),
);
const Tag = z.union([z.string(), z.number()]).catch('');
const Words = z.record(
  z.string(),
  z.object({ category: z.string(), tags: z.array(Tag).default([]) }),
);

type Node = z.infer<typeof Nodes>[string];

function drawn(node: Node): string {
  const plain = node.every(([, attributes]) => Object.keys(attributes).join() === 'd');
  return plain
    ? node
        .flatMap(([, attributes]) => Object.values(attributes))
        .map((d) => d.replace(/^m/, 'M'))
        .join('')
    : node.map(([tag, attributes]) => element(tag, attributes)).join('');
}

const drawnAll = (nodes: z.infer<typeof Nodes>) =>
  Object.fromEntries(Object.entries(nodes).map(([name, node]) => [name, drawn(node)]));

/** Where the outlines are, in the package installed here. */
export function tablerOutlines(): string {
  const onlyExported = createRequire(import.meta.url).resolve('@tabler/icons/outline/plus.svg');
  return join(onlyExported, '../../..', 'tabler-nodes-outline.json');
}

function readFromPackage(file: string): unknown {
  return JSON.parse(readFileSync(join(tablerOutlines(), '..', file), 'utf8'));
}

/** The Tabler icons of the package installed here, in the form the page and the
 *  command read. */
export function tablerFromPackage(): TablerIcons {
  const words = Object.entries(Words.parse(readFromPackage('icons.json')));
  return {
    outline: drawnAll(Nodes.parse(readFromPackage('tabler-nodes-outline.json'))),
    filled: drawnAll(Nodes.parse(readFromPackage('tabler-nodes-filled.json'))),
    words: Object.fromEntries(
      words.map(([name, { category, tags }]) => [
        name,
        [...tags, category].join(' ').toLowerCase(),
      ]),
    ),
  };
}
