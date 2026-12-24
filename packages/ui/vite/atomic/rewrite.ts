import type { Node } from './ast.ts';
import { type BoxLeaf, compileBox } from './box-props.ts';
import { type CompiledLeaf, compileDeclaration } from './declaration.ts';
import { evaluate } from './evaluate.ts';
import type { ModuleLoader, ModuleScope } from './module-scope.ts';
import { properties, type RecipeLayers, recipeLayers } from './recipe-shape.ts';
import { Unstatic } from './unstatic.ts';

export interface Skip {
  readonly line: number;
  readonly reason: string;
}

interface Edit {
  readonly node: Node;
  readonly leaf: CompiledLeaf;
}

function slotNodes({ flat, layers }: RecipeLayers, styled: ReadonlySet<string>): Node[] {
  if (flat) {
    return styled.has('root') ? [...layers] : [];
  }
  return layers.flatMap((layer) =>
    [...properties(layer)].filter(([slot]) => styled.has(slot)).map(([, node]) => node),
  );
}

/** What one module's declarations compile to. A declaration the evaluator
 *  cannot read is recorded in `skipped` and stays as written. */
export class Rewrite {
  readonly edits: Edit[] = [];
  readonly boxes: BoxLeaf[] = [];
  readonly skipped: Skip[] = [];
  /** The arguments of the calls whose every layer compiled. */
  readonly whole = new Set<Node>();
  private readonly code: string;
  private readonly scope: ModuleScope;
  private readonly loader: ModuleLoader;

  constructor(code: string, scope: ModuleScope, loader: ModuleLoader) {
    this.code = code;
    this.scope = scope;
    this.loader = loader;
  }

  get isEmpty(): boolean {
    return this.edits.length === 0 && this.boxes.length === 0;
  }

  skip(node: Node, reason: string): void {
    this.skipped.push({ line: this.code.slice(0, node.start).split('\n').length, reason });
  }

  box(opening: Node, locals: ReadonlySet<string>): void {
    const box = this.attempt(opening, () =>
      compileBox(opening, locals, (node) => evaluate(node, this.scope, this.loader)),
    );
    if (box) {
      this.boxes.push(box);
    }
  }

  single(node: Node): boolean {
    const leaf = this.leaf(node);
    if (leaf) {
      this.edits.push({ node, leaf });
    }
    return leaf !== null;
  }

  /** Each entry of a `styles({...})` set on its own: one that fails stays. */
  set(object: Node): void {
    const compiled = [...properties(object).values()].map((value) => this.single(value));
    if (compiled.every(Boolean)) {
      this.whole.add(object);
    }
  }

  /** A recipe compiles whole per slot, or not at all: its layers merge as
   *  classes or as longhands, never both. Every slot paints unless `styled`
   *  names the ones that do. */
  recipe(config: Node, styled?: ReadonlySet<string>): void {
    const shape = this.attempt(config, () => recipeLayers(config));
    if (!shape) {
      return;
    }
    const foreign = shape.layers.find((layer) => layer.type !== 'ObjectExpression');
    if (foreign && !shape.flat) {
      this.skip(foreign, 'a layer not written inline');
      return;
    }
    const edits: Edit[] = [];
    for (const node of slotNodes(shape, styled ?? new Set(shape.slots))) {
      const leaf = this.leaf(node);
      if (!leaf) {
        return;
      }
      edits.push({ node, leaf });
    }
    this.edits.push(...edits);
    if (shape.slots.every((slot) => !styled || styled.has(slot))) {
      this.whole.add(config);
    }
  }

  private leaf(node: Node): CompiledLeaf | null {
    return this.attempt(node, () => {
      const value = evaluate(node, this.scope, this.loader);
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new Unstatic('a declaration that is not an object');
      }
      return compileDeclaration(value);
    });
  }

  private attempt<T>(node: Node, read: () => T): T | null {
    try {
      return read();
    } catch (error) {
      if (!(error instanceof Unstatic)) {
        throw error;
      }
      this.skip(node, error.reason);
      return null;
    }
  }
}
