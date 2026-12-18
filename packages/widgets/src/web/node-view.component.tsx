import { gradient, style, styles, useStyles } from '@kromatv/ui/kit';
import { Wheel } from '@kromatv/ui/kit/atoms/wheel';
import type { ReactElement } from 'react';
import {
  Image,
  Pressable,
  type StyleProp,
  Text,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';
import type {
  ResolvedImage,
  ResolvedLink,
  ResolvedNode,
  ResolvedProgress,
  ResolvedStack,
  ResolvedText,
} from '../resolve/resolve';
import { ink, type Paint, ROLE_INK, withAlpha } from './ink';
import { filling, OVER, placement } from './placement';

type Placed<T> = { node: T; paint: Paint; place: StyleProp<ViewStyle> };

type Keyed = Placed<ResolvedNode> & { at: string };

const layoutDefinition = styles({
  row: { flexDirection: 'row' },
  column: { flexDirection: 'column' },
  layer: { flexDirection: 'column' },
  'align-start': { alignItems: 'flex-start' },
  'align-center': { alignItems: 'center' },
  'align-end': { alignItems: 'flex-end' },
  'align-stretch': { alignItems: 'stretch' },
  'justify-start': { justifyContent: 'flex-start' },
  'justify-center': { justifyContent: 'center' },
  'justify-end': { justifyContent: 'flex-end' },
  'justify-between': { justifyContent: 'space-between' },
});

const textDefinition = styles({
  start: { textAlign: 'auto' },
  center: { textAlign: 'center' },
  end: { textAlign: 'right' },
  upper: { textTransform: 'uppercase' },
});

const CLIP = style({ overflow: 'hidden' });
const COVER = style({ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' });
const BAR = style({ height: 4, borderRadius: 2, overflow: 'hidden' });
const GRAY = style({ filter: 'grayscale(1)' });
const WHITE_MARK = style({ filter: 'grayscale(1) brightness(1.8)' });

const WEIGHTS = ['100', '200', '300', '400', '500', '600', '700', '800', '900'] as const;

function surface(node: ResolvedStack, paint: Paint): ViewStyle {
  const { space, radius } = paint.tokens;
  return {
    gap: space[node.gap ?? 'none'],
    padding: space[node.padding ?? 'none'],
    borderRadius: node.radius ? radius[node.radius] : undefined,
    backgroundColor: node.fill && !paint.vibrant ? ink(node.fill, paint) : undefined,
  };
}

function children(node: ResolvedStack, paint: Paint): Keyed[] {
  return node.children.map((child, index) => {
    const place = node.axis === 'layer' ? null : placement(child, node.axis, paint.tokens);
    const inLayer = index === 0 ? filling(child, paint.tokens) : OVER;
    return { at: `${index}`, node: child, paint, place: place ?? inLayer };
  });
}

function element({ at, ...props }: Keyed): ReactElement {
  return <NodeView key={at} {...props} />;
}

function Stack({ node, paint, place }: Readonly<Placed<ResolvedStack>>) {
  const layout = useStyles(layoutDefinition);
  const shape = [
    layout[node.axis],
    layout[`align-${node.align ?? 'start'}`],
    layout[`justify-${node.justify ?? 'start'}`],
    node.radius ? CLIP : null,
  ];
  return (
    <View style={[place, shape, surface(node, paint)]}>{children(node, paint).map(element)}</View>
  );
}

function typeStyle(node: ResolvedText, paint: Paint): TextStyle {
  const type = paint.tokens.type[node.role];
  const step = Math.min(WEIGHTS.length, Math.max(1, Math.round(type.weight / 100)));
  return {
    fontFamily: paint.font,
    fontSize: type.size,
    fontWeight: WEIGHTS[step - 1] ?? '400',
    lineHeight: type.lineHeight,
    letterSpacing: type.tracking,
    color: ink(node.color ?? ROLE_INK[node.role], paint),
  };
}

function Words({ node, paint, place }: Readonly<Placed<ResolvedText>>) {
  const text = useStyles(textDefinition);
  const upper = paint.tokens.type[node.role].uppercase ? text.upper : null;
  return (
    <Text
      numberOfLines={node.lines}
      style={[place, text[node.align ?? 'start'], upper, typeStyle(node, paint)]}
    >
      {node.value}
    </Text>
  );
}

function scrim(paint: Paint): ViewStyle {
  const base = paint.tokens.colors.bg ?? '#000000';
  const stops = paint.tokens.scrim
    .map(({ at, alpha }) => `${withAlpha(base, alpha)} ${Math.round(at * 100)}%`)
    .join(', ');
  return gradient(`linear-gradient(to top, ${stops})`);
}

function Artwork({ node, paint, place }: Readonly<Placed<ResolvedImage>>) {
  const radius = node.radius ? paint.tokens.radius[node.radius] : 0;
  return (
    <View style={[place, CLIP, { borderRadius: radius }, paint.vibrant ? GRAY : null]}>
      <Image source={{ uri: paint.imageUrl(node.source) }} resizeMode={node.fit} style={COVER} />
      {node.scrim && !paint.vibrant ? <View style={[OVER, scrim(paint)]} /> : null}
    </View>
  );
}

function Bar({ node, paint, place }: Readonly<Placed<ResolvedProgress>>) {
  const percent = Math.round(node.value * 100);
  return (
    <View
      role="progressbar"
      aria-valuenow={percent}
      style={[place, BAR, { backgroundColor: ink(node.track ?? 'borderStrong', paint) }]}
    >
      <View
        style={[BAR, { width: `${percent}%`, backgroundColor: ink(node.color ?? 'accent', paint) }]}
      />
    </View>
  );
}

function Tap({ node, paint, place }: Readonly<Placed<ResolvedLink>>) {
  return (
    <Pressable role="link" onPress={() => paint.open(node.href)} style={place}>
      <NodeView node={node.child} paint={paint} place={filling(node.child, paint.tokens)} />
    </Pressable>
  );
}

function Mark({
  size,
  paint,
  place,
}: Readonly<{ size: number; paint: Paint; place: StyleProp<ViewStyle> }>) {
  return (
    <View style={[place, paint.vibrant ? WHITE_MARK : null]}>
      <Wheel size={size} />
    </View>
  );
}

/** One resolved node, drawn with React Native primitives at the place its parent gave it. */
export function NodeView({ node, paint, place }: Readonly<Placed<ResolvedNode>>): ReactElement {
  switch (node.type) {
    case 'stack':
      return <Stack node={node} paint={paint} place={place} />;
    case 'text':
      return <Words node={node} paint={paint} place={place} />;
    case 'image':
      return <Artwork node={node} paint={paint} place={place} />;
    case 'progress':
      return <Bar node={node} paint={paint} place={place} />;
    case 'link':
      return <Tap node={node} paint={paint} place={place} />;
    case 'mark':
      return <Mark size={node.size} paint={paint} place={place} />;
    default:
      return <View style={place} />;
  }
}
