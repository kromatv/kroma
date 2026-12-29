import { firstFocusable, focusableIn } from './descent';
import { type Direction, type Move, moveOf } from './directions';
import { fallbackFocus } from './fallback-focus';
import { FocusOwner } from './focus-owner';
import { FocusTree, type NodeConfig, type TreeNode } from './focus-tree';
import { resolveMove } from './resolve-move';

/** How long OK, or a pointer, stays down before a press is a hold. */
export const HOLD_MS = 500;

interface Press {
  readonly id: string;
  timer: ReturnType<typeof setTimeout> | null;
}

/** The focus tree a D-pad walks. Registration is idempotent, exactly one node
 *  holds the focus, and a lock counts so overlapping surfaces can unlock in any
 *  order. A lock stops {@link handle}, never {@link focus}.
 *
 *  OK on a node that {@link NodeConfig.holds} selects on `release` instead of
 *  on `enter`, and turns into a long select once it has been down for half a
 *  second or the platform reports `hold`. */
export class SpatialNavigator {
  private readonly tree = new FocusTree();
  private readonly owner = new FocusOwner(this.tree);
  private locks = 0;
  private press: Press | null = null;

  onEdge?: (direction: Direction) => void;

  /** A node joined the tree. The moment a focus that named an unreachable node
   *  is worth trying again. */
  onRegister?: () => void;

  /** Routes presses that run off the edge to `handler` until the returned function is called. */
  routeEdge(handler: (direction: Direction) => void): () => void {
    this.onEdge = handler;
    return () => {
      this.onEdge = undefined;
    };
  }

  /** Calls `handler` whenever a node joins the tree, until the returned function is called. */
  watchRegistrations(handler: () => void): () => void {
    this.onRegister = handler;
    return () => {
      this.onRegister = undefined;
    };
  }

  get focusedId(): string | null {
    return this.owner.focusedNode?.id ?? null;
  }

  get locked(): boolean {
    return this.locks > 0;
  }

  registerNode(id: string, config: NodeConfig): void {
    this.tree.register(id, config);
    this.onRegister?.();
  }

  unregisterNode(id: string): void {
    const node = this.tree.get(id);
    if (node === undefined) {
      return;
    }
    const focused = this.owner.focusedNode;
    if (focused !== null && this.tree.contains(node, focused)) {
      this.owner.move(fallbackFocus(this.tree, node));
    }
    this.tree.remove(node);
  }

  focus(id: string): boolean {
    const node = this.tree.reachable(id);
    if (node === undefined) {
      return false;
    }
    const target = focusableIn(this.tree, node);
    if (target === null) {
      return false;
    }
    this.owner.move(target);
    return true;
  }

  /** Lets go of where the containers under `id` were last left: the next move in opens them as the
   *  first one did. */
  forget(id: string): void {
    const node = this.tree.get(id);
    if (node !== undefined) {
      this.tree.forget(node);
    }
  }

  handle(direction: Direction): boolean {
    if (direction === 'release') {
      return this.release();
    }
    if (this.locked) {
      return false;
    }
    if (this.answered(direction)) {
      return true;
    }
    if (direction === 'hold') {
      return this.longSelect();
    }
    const move = moveOf(direction);
    return move === null ? this.select() : this.step(direction, move);
  }

  private step(direction: Direction, move: Move): boolean {
    this.drop();
    const from = this.owner.focusedNode;
    const target = from === null ? firstFocusable(this.tree) : resolveMove(this.tree, from, move);
    if (target === null) {
      this.onEdge?.(direction);
      return false;
    }
    this.owner.move(target);
    return true;
  }

  private answered(direction: Direction): boolean {
    const focused = this.owner.focusedNode;
    if (focused === null) {
      return false;
    }
    return [focused, ...this.tree.ancestorsOf(focused)].some(
      (node) => node.config.onKey?.(direction) === true,
    );
  }

  lock(): void {
    this.locks += 1;
  }

  unlock(): void {
    this.locks = Math.max(0, this.locks - 1);
  }

  private select(): boolean {
    const focused = this.owner.focusedNode;
    if (focused === null) {
      return false;
    }
    if (focused.config.holds?.() !== true) {
      focused.config.onSelect?.();
      return true;
    }
    this.press ??= { id: focused.id, timer: setTimeout(() => this.longSelect(), HOLD_MS) };
    return true;
  }

  private release(): boolean {
    const press = this.press;
    if (press === null) {
      return false;
    }
    this.drop();
    if (this.locked) {
      return false;
    }
    if (press.timer === null) {
      return true;
    }
    const focused = this.owner.focusedNode;
    if (focused?.id === press.id) {
      focused.config.onSelect?.();
    }
    return true;
  }

  private longSelect(): boolean {
    this.stopTimer();
    if (this.press) {
      this.press.timer = null;
    }
    const focused = this.owner.focusedNode;
    if (this.locked || focused === null || this.pressedElsewhere(focused)) {
      return false;
    }
    if (focused.config.holds?.() === true) {
      focused.config.onLongSelect?.();
    } else {
      focused.config.onSelect?.();
    }
    return true;
  }

  private pressedElsewhere(focused: TreeNode): boolean {
    return this.press !== null && this.press.id !== focused.id;
  }

  private stopTimer(): void {
    if (this.press?.timer) {
      clearTimeout(this.press.timer);
    }
  }

  private drop(): void {
    this.stopTimer();
    this.press = null;
  }
}
