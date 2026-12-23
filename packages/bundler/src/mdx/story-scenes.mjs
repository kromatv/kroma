// The scenes of a `.story.mdx`, lifted out of the document at compile time.
//
// A `<Scene>` is written once, in the prose, the way a document is written: its
// take is a CHILD, not an attribute. A plain JSX child is a fixed composition;
// an `{(args) => ...}` expression child reads the live args, so the controls
// keep driving it; a scene with neither reuses the story's own render with its
// `args` merged in. The workbench also needs the scenes as DATA - a tab per
// scene, each with a render and the source it was written as - without mounting
// the document to find out. So this remark plugin splits each Scene's children
// into the take and the prose, moves the take onto the element as an
// `example`/`render` attribute the Scene component understands, and injects
// `export const __scenes = [...]` beside the document.
//
// Because this runs in the shared MDX options, Metro compiles it too - so a
// scene's source text reaches a television, which the `.story.mdx` reader
// (story-code-read.ts, Vite-only) never could.
//
// Plain `.mjs` for the same reason as mdx.mjs beside it: Metro's transformer
// workers run under plain node and reach this file through `import()`.

import { literal, namedExport } from './estree.mjs';
import { sceneObject } from './scene-object.mjs';
import { renderCode } from './story-render.mjs';

const SUFFIX = '.story.mdx';

function collect(node, found) {
  if (node.type === 'mdxJsxFlowElement' && node.name === 'Scene') {
    found.push(node);
  }
  if (!Array.isArray(node.children)) {
    return;
  }
  for (const child of node.children) {
    collect(child, found);
  }
}

const GUIDED = new Set(['Do', 'Dont']);

const isGuidance = (node) => node.type === 'mdxJsxFlowElement' && GUIDED.has(node.name);

// A do and the don't it answers are written as two blocks, because that is how
// they read in a source file - one list of each. They BELONG side by side, so a
// run of them becomes one `<Guidance>` here rather than asking every document to
// wrap its own. Nothing an author writes changes; the pair simply arrives at the
// renderer as a pair.
function pairGuidance(tree) {
  const out = [];
  for (const node of tree.children) {
    const last = out.at(-1);
    if (isGuidance(node) && last?.type === 'mdxJsxFlowElement' && last.name === 'Guidance') {
      last.children.push(node);
      continue;
    }
    if (isGuidance(node)) {
      out.push({ type: 'mdxJsxFlowElement', name: 'Guidance', attributes: [], children: [node] });
      continue;
    }
    out.push(node);
  }
  tree.children = out;
}

/** Lifts every `<Scene>` of a `*.story.mdx` into `export const __scenes`, in
 * document order, each carrying its name, its `args`, the take written as its
 * child, and that take's source text; and the declaration's own `render`
 * source into `export const __code`. The element keeps the take as a
 * compiler-set prop and its prose as children. Any other file passes through
 * untouched. */
export function remarkStoryScenes() {
  return (tree, file) => {
    if (!String(file.path ?? '').endsWith(SUFFIX)) {
      return;
    }
    const doc = String(file.value);
    const found = [];
    collect(tree, found);
    if (found.length > 0) {
      const elements = found.map((node) => sceneObject(node, file));
      tree.children.push(namedExport('__scenes', { type: 'ArrayExpression', elements }));
    }
    const code = renderCode(tree, doc);
    if (code) {
      tree.children.push(namedExport('__code', literal(code)));
    }
    pairGuidance(tree);
  };
}
