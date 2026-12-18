import { nodesOf, oneNode, type WidgetChildren } from '../jsx/children';
import type {
  Align,
  Axis,
  Binding,
  Justify,
  NumberValue,
  Path,
  RadiusName,
  SpaceName,
  TextRole,
  TextValue,
  WidgetNode,
} from '../template/schema';

/** Reads a field of the widget's data where a value is expected. */
export function bind(path: Path): Binding {
  return { bind: path };
}

type StackProps = {
  /** Space between children, from the phone ramp. */
  gap?: SpaceName;
  padding?: SpaceName;
  /** Where children sit across the axis. */
  align?: Align;
  /** How children share the axis; `between` pushes the first and last to the ends. */
  justify?: Justify;
  /** A colour token name, such as `surface1`. */
  fill?: string;
  radius?: RadiusName;
  /** Takes the room left in the parent stack. */
  grow?: boolean;
  children?: WidgetChildren;
};

function stack(axis: Axis, { children, grow, ...rest }: StackProps): WidgetNode {
  return {
    type: 'stack',
    axis,
    ...rest,
    ...(grow ? { grow: true } : {}),
    children: nodesOf(children),
  };
}

type TextProps = {
  children: TextValue;
  /** A colour token name; the role's own ink when left out. */
  color?: string;
  /** The most lines drawn before the text is cut with an ellipsis. */
  lines?: number;
  align?: 'start' | 'center' | 'end';
};

function textOf(role: TextRole, { children, ...rest }: TextProps): WidgetNode {
  return { type: 'text', role, value: children, ...rest };
}

type ArtworkProps = {
  /** A file in the shared images folder or an http(s) URL; nothing is drawn when empty. */
  source: TextValue;
  fit?: 'cover' | 'contain';
  /** Width over height; the artwork fills its frame when left out. */
  aspect?: number;
  /** A fixed width in points (dp on Android). */
  width?: number;
  radius?: RadiusName;
  /** Darkens the lower part so text laid over it stays readable. */
  scrim?: boolean;
  grow?: boolean;
};

function artwork({ fit, scrim, grow, ...rest }: ArtworkProps): WidgetNode {
  return {
    type: 'image',
    fit: fit ?? 'cover',
    ...rest,
    ...(scrim ? { scrim: true } : {}),
    ...(grow ? { grow: true } : {}),
  };
}

type ProgressProps = { value: NumberValue; color?: string; track?: string };

type EachProps = {
  /** A list in the data; inside, bindings read the current item. */
  of: Path;
  limit?: number;
  children: WidgetChildren;
};

type WhenProps = {
  /** Drawn when this field is set: not empty, not zero, not false. */
  test: Path;
  children: WidgetChildren;
  fallback?: WidgetChildren;
};

function when({ test, children, fallback }: WhenProps): WidgetNode {
  const otherwise = nodesOf(fallback).length ? { otherwise: oneNode(fallback) } : {};
  return { type: 'when', test, child: oneNode(children), ...otherwise };
}

/** The parts every KROMA widget is written with, in the kit's vocabulary. Each
 * maps to one SwiftUI view, one Glance composable and one web element. */
export const Widget = {
  Column: (props: StackProps) => stack('column', props),
  Row: (props: StackProps) => stack('row', props),
  Layer: (props: StackProps) => stack('layer', props),
  Heading: (props: TextProps) => textOf('heading', props),
  Title: (props: TextProps) => textOf('title', props),
  Subtitle: (props: TextProps) => textOf('subtitle', props),
  Detail: (props: TextProps) => textOf('detail', props),
  Artwork: artwork,
  Progress: (props: ProgressProps): WidgetNode => ({ type: 'progress', ...props }),
  Spacer: (props: { size?: SpaceName }): WidgetNode => ({ type: 'spacer', ...props }),
  Mark: (props: { size: number }): WidgetNode => ({ type: 'mark', ...props }),
  Link: ({ href, children }: { href: TextValue; children: WidgetChildren }): WidgetNode => ({
    type: 'link',
    href,
    child: oneNode(children),
  }),
  Each: ({ of, limit, children }: EachProps): WidgetNode => ({
    type: 'each',
    of,
    ...(limit ? { limit } : {}),
    child: oneNode(children),
  }),
  When: when,
};
