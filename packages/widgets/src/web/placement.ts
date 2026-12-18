import { style } from '@kromatv/ui/kit';
import type { StyleProp, ViewStyle } from 'react-native';
import type { ResolvedImage, ResolvedNode } from '../resolve/resolve';
import type { Axis, Tokens } from '../template/schema';

type Flex = { width: boolean; height: boolean };

const NONE: Flex = { width: false, height: false };
const BOTH: Flex = { width: true, height: true };

export const FILL = style({ flexGrow: 1, alignSelf: 'stretch' });
export const OVER = style({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 });
const STRETCH = style({ alignSelf: 'stretch' });
const GROW = style({ flexGrow: 1, flexBasis: 0 });
const SHRINK = style({ flexShrink: 1 });
const RIGID = style({ flexShrink: 0 });

function imageFlex({ aspect, width }: ResolvedImage, axis: Axis): Flex {
  if (aspect === undefined) {
    return width === undefined ? BOTH : { width: false, height: true };
  }
  if (width !== undefined) {
    return NONE;
  }
  return axis === 'row' ? { width: false, height: true } : { width: true, height: false };
}

function stackFlex(node: Extract<ResolvedNode, { type: 'stack' }>): Flex {
  const [first] = node.children;
  if (node.axis === 'layer') {
    return first ? flexOf(first, 'column') : NONE;
  }
  const inner = node.children.map((child) => flexOf(child, node.axis));
  const spread = node.justify !== undefined && node.justify !== 'start';
  return {
    width: inner.some((f) => f.width) || (spread && node.axis === 'row'),
    height: inner.some((f) => f.height) || (spread && node.axis === 'column'),
  };
}

/** Which ways a node takes all the room it is offered, the way SwiftUI sizes a
 * view: a bar fills its width, an unsized image both ways, a spacer its stack's
 * axis, and a stack whichever ways any of its children does, and along its
 * own axis when it spreads them. A layer is as flexible as its first child,
 * which sizes it. */
export function flexOf(node: ResolvedNode, axis: Axis): Flex {
  switch (node.type) {
    case 'stack':
      return stackFlex(node);
    case 'image':
      return imageFlex(node, axis);
    case 'progress':
      return { width: true, height: false };
    case 'spacer':
      return node.size === undefined ? { width: axis === 'row', height: axis !== 'row' } : NONE;
    case 'link':
      return flexOf(node.child, axis);
    default:
      return NONE;
  }
}

function sizeOf(node: ResolvedNode, axis: Axis, tokens: Tokens): ViewStyle | null {
  if (node.type === 'image' && (node.width !== undefined || node.aspect !== undefined)) {
    return { width: node.width, aspectRatio: node.aspect };
  }
  if (node.type === 'mark') {
    return { width: node.size, height: node.size };
  }
  if (node.type === 'spacer' && node.size !== undefined) {
    const length = tokens.space[node.size];
    return axis === 'row' ? { width: length } : { height: length };
  }
  return null;
}

function rigid(node: ResolvedNode): boolean {
  switch (node.type) {
    case 'link':
      return rigid(node.child);
    case 'stack':
      return node.axis === 'layer' && node.children[0] !== undefined && rigid(node.children[0]);
    case 'image':
      return node.width !== undefined || node.aspect !== undefined;
    case 'spacer':
      return node.size !== undefined;
    default:
      return node.type === 'mark';
  }
}

function grows(node: ResolvedNode): boolean {
  if (node.type === 'link') {
    return grows(node.child);
  }
  return (node.type === 'stack' || node.type === 'image') && node.grow === true;
}

/** How a node sits in a row or a column: what it takes of the room, before
 * anything about how it looks. */
export function placement(node: ResolvedNode, axis: Axis, tokens: Tokens): StyleProp<ViewStyle> {
  const flex = flexOf(node, axis);
  const [main, cross] = axis === 'row' ? [flex.width, flex.height] : [flex.height, flex.width];
  return [
    rigid(node) ? RIGID : SHRINK,
    sizeOf(node, axis, tokens),
    cross ? STRETCH : null,
    main || grows(node) ? GROW : null,
  ];
}

/** A node filling the frame it was given, by a link, a layer or the widget,
 * still at its own size where it has one. */
export function filling(node: ResolvedNode, tokens: Tokens): StyleProp<ViewStyle> {
  return [FILL, sizeOf(node, 'column', tokens)];
}
