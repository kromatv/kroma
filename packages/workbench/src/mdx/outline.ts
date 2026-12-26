// MDX gives no table of contents, so each heading reports itself as it lays out. At run time, so
// Vite and Metro agree and no IntersectionObserver is needed.

import {
  createContext,
  isValidElement,
  type ReactNode,
  useCallback,
  useContext,
  useId,
  useMemo,
  useState,
} from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { slug } from '../story/registry';

/** One heading of the document. `y` is measured from the top of the document,
 * which is `top` below the top of the scroller. */
interface Section {
  /** The slug of the heading's own words, so a link to it is one a reader can
   *  make sense of and paste. */
  id: string;
  label: string;
  level: number;
  y: number;
}

interface OutlineSink {
  /** Always the same for a `key`, so a second render never renames a section. */
  claim: (key: string, base: string) => string;
  reportSection: (section: Section) => void;
  reportTop: (y: number) => void;
}

// Absent outside an article: a story's prose has no outline to report to.
const OutlineContext = createContext<OutlineSink | null>(null);

const UNNAMED = 'section';

interface SectionHandle {
  /** Absent outside an article. */
  id?: string;
  onLayout?: (event: LayoutChangeEvent) => void;
}

/** A heading's own id and `onLayout`. */
function useSection(level: number, children: ReactNode): SectionHandle {
  const sink = useContext(OutlineContext);
  const key = useId();
  const label = useMemo(() => textOf(children), [children]);
  const id = sink ? sink.claim(key, slug(label) || UNNAMED) : undefined;
  const report = useCallback(
    (event: LayoutChangeEvent) =>
      sink?.reportSection({ id: id as string, label, level, y: event.nativeEvent.layout.y }),
    [sink, id, label, level],
  );
  return { id, onLayout: id ? report : undefined };
}

/** Where the document itself starts, which every heading's `y` is relative to. */
function useDocumentTop(): ((event: LayoutChangeEvent) => void) | undefined {
  const sink = useContext(OutlineContext);
  const report = useCallback(
    (event: LayoutChangeEvent) => sink?.reportTop(event.nativeEvent.layout.y),
    [sink],
  );
  return sink ? report : undefined;
}

interface Outline {
  sections: readonly Section[];
  top: number;
  sink: OutlineSink;
}

interface Claims {
  byKey: Map<string, string>;
  byBase: Map<string, number>;
}

/** Collects the outline of the document keyed by `article`, in reading order.
 * Changing the key empties it in the same render, so a page never inherits the
 * sections of the one before it. */
function useOutline(article: string): Outline {
  const [seen, setSeen] = useState<{ article: string; sections: readonly Section[]; top: number }>({
    article,
    sections: [],
    top: 0,
  });
  const [claimed, setClaimed] = useState<{ article: string; claims: Claims }>({
    article,
    claims: { byKey: new Map(), byBase: new Map() },
  });
  if (seen.article !== article) {
    setSeen({ article, sections: [], top: 0 });
  }
  if (claimed.article !== article) {
    setClaimed({ article, claims: { byKey: new Map(), byBase: new Map() } });
  }

  // The same words twice are two addresses, and the second takes `-2`.
  const claim = useCallback(
    (key: string, base: string) => {
      const { byKey, byBase } = claimed.claims;
      const known = byKey.get(key);
      if (known) {
        return known;
      }
      const nth = (byBase.get(base) ?? 0) + 1;
      byBase.set(base, nth);
      const id = nth === 1 ? base : `${base}-${nth}`;
      byKey.set(key, id);
      return id;
    },
    [claimed],
  );

  const reportSection = (next: Section) => {
    setSeen((prev) => {
      const at = prev.sections.findIndex((entry) => entry.id === next.id);
      if (at < 0) {
        return { ...prev, sections: [...prev.sections, next] };
      }
      const found = prev.sections[at];
      if (found?.y === next.y && found.label === next.label) {
        return prev;
      }
      const sections = [...prev.sections];
      sections[at] = next;
      return { ...prev, sections };
    });
  };

  const reportTop = (y: number) => {
    setSeen((prev) => (prev.top === y ? prev : { ...prev, top: y }));
  };

  const sink = { claim, reportSection, reportTop };
  // By position: the order of arrival is not the document's.
  const sections = useMemo(
    () => (seen.article === article ? [...seen.sections].sort((a, b) => a.y - b.y) : []),
    [seen, article],
  );
  return { sections, top: seen.article === article ? seen.top : 0, sink };
}

const ACTIVE_BAND = 96;

// A scroll ends a little before the arithmetic says so.
const END_SLACK = 2;

/** The section the reader is inside, read off a scroll event: the last heading
 * to have passed the top of the window, and nothing while the article is still
 * on its opening lines.
 *
 * The end of the document hands it to the last section outright, because a
 * closing section is usually shorter than the window and would otherwise never
 * reach the top of it - the list would go quiet exactly where the reader
 * stopped. */
function sectionAtScroll(
  sections: readonly Section[],
  top: number,
  event: {
    contentOffset: { y: number };
    contentSize: { height: number };
    layoutMeasurement: { height: number };
  },
): string | undefined {
  const { contentOffset, contentSize, layoutMeasurement } = event;
  const atEnd = contentOffset.y + layoutMeasurement.height >= contentSize.height - END_SLACK;
  const passed = sections.filter(({ y }) => atEnd || top + y - ACTIVE_BAND <= contentOffset.y);
  return passed.at(-1)?.id;
}

/** The flattened text of a heading: MDX gives it as a tree of inline marks, and
 * an outline entry is a string. */
function textOf(node: ReactNode): string {
  if (typeof node === 'string') {
    return node;
  }
  if (typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(textOf).join('');
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return textOf(node.props.children);
  }
  return '';
}

export type { Section };
export {
  ACTIVE_BAND,
  OutlineContext,
  sectionAtScroll,
  textOf,
  useDocumentTop,
  useOutline,
  useSection,
};
