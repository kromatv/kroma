/** Where a node stands and how large it is, 0 for a side left out. */
export interface NodeBox {
  width?: number;
  height?: number;
  top?: number;
  left?: number;
}

type BoxOf = (node: Element) => NodeBox | undefined;

const SIDES = {
  offsetWidth: 'width',
  offsetHeight: 'height',
  offsetTop: 'top',
  offsetLeft: 'left',
} as const;

const unmeasured: BoxOf = () => undefined;

interface Sizes {
  boxOf: BoxOf;
  readonly watches: Set<SizeWatch>;
}

declare global {
  var kromaTestSizes: Sizes | undefined;
}

const sizes: Sizes = (globalThis.kromaTestSizes ??= { boxOf: unmeasured, watches: new Set() });

function entryOf(target: Element): ResizeObserverEntry {
  const contentRect = target.getBoundingClientRect();
  return {
    target,
    contentRect,
    borderBoxSize: [],
    contentBoxSize: [],
    devicePixelContentBoxSize: [],
  };
}

class SizeWatch implements ResizeObserver {
  private readonly nodes = new Set<Element>();

  constructor(private readonly onResize: ResizeObserverCallback) {
    sizes.watches.add(this);
  }

  observe(node: Element) {
    this.nodes.add(node);
    this.report([node]);
  }

  unobserve(node: Element) {
    this.nodes.delete(node);
  }

  disconnect() {
    this.nodes.clear();
  }

  report(nodes: Iterable<Element> = this.nodes) {
    const sized = [...nodes].filter((node) => sizes.boxOf(node));
    if (sized.length > 0) {
      this.onResize(sized.map(entryOf), this);
    }
  }
}

function fakeSide(side: keyof typeof SIDES): () => void {
  const real = Object.getOwnPropertyDescriptor(HTMLElement.prototype, side);
  Object.defineProperty(HTMLElement.prototype, side, {
    configurable: true,
    get(this: HTMLElement) {
      return sizes.boxOf(this)?.[SIDES[side]] ?? 0;
    },
  });
  return () => {
    Object.defineProperty(HTMLElement.prototype, side, { ...real });
  };
}

/** Gives every node the box `given` says, and reports it to whatever watches its
 * size, as a browser would and jsdom does not. A node `given` knows nothing of is
 * not measured yet. Answers the call that ends it, so `beforeAll(() => sizedBy(...))`
 * ends it with the file: react-native-web keeps the first observer it builds, and
 * one that went on measuring would size the tests of the next file. */
export function sizedBy(given: BoxOf): () => void {
  sizes.boxOf = given;
  Object.assign(globalThis, { ResizeObserver: SizeWatch });
  const restore = [
    fakeSide('offsetWidth'),
    fakeSide('offsetHeight'),
    fakeSide('offsetTop'),
    fakeSide('offsetLeft'),
  ];
  return () => {
    sizes.boxOf = unmeasured;
    Reflect.deleteProperty(globalThis, 'ResizeObserver');
    for (const undo of restore) {
      undo();
    }
  };
}

/** Reports every watched node again, once the boxes of a test are known. */
export function reportSizes(): void {
  for (const watch of sizes.watches) {
    watch.report();
  }
}
