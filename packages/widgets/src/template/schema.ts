import { z } from 'zod';

/** A dotted path into a widget's data. Inside `each` it is read against the
 * current item; a leading `/` reads it against the root. */
export const Path = z.string().nonempty();
export type Path = z.infer<typeof Path>;

export const Binding = z.object({ bind: Path });
export type Binding = z.infer<typeof Binding>;

export const TextValue = z.union([z.string(), Binding]);
export type TextValue = z.infer<typeof TextValue>;

export const NumberValue = z.union([z.number(), Binding]);
export type NumberValue = z.infer<typeof NumberValue>;

export const ColorName = z.string().nonempty();
export const SpaceName = z.enum(['none', 'xs', 'sm', 'md', 'lg', 'xl']);
export type SpaceName = z.infer<typeof SpaceName>;
export const RadiusName = z.enum(['none', 'sm', 'md', 'lg', 'xl', 'pill']);
export type RadiusName = z.infer<typeof RadiusName>;
export const TextRole = z.enum(['heading', 'title', 'subtitle', 'detail']);
export type TextRole = z.infer<typeof TextRole>;

export const Axis = z.enum(['column', 'row', 'layer']);
export type Axis = z.infer<typeof Axis>;
export const Align = z.enum(['start', 'center', 'end', 'stretch']);
export type Align = z.infer<typeof Align>;
export const Justify = z.enum(['start', 'center', 'end', 'between']);
export type Justify = z.infer<typeof Justify>;

const StackNode = z.object({
  type: z.literal('stack'),
  axis: Axis,
  gap: SpaceName.optional(),
  padding: SpaceName.optional(),
  align: Align.optional(),
  justify: Justify.optional(),
  fill: ColorName.optional(),
  radius: RadiusName.optional(),
  grow: z.literal(true).optional(),
  get children() {
    return z.array(WidgetNode);
  },
});

const TextNode = z.object({
  type: z.literal('text'),
  role: TextRole,
  value: TextValue,
  color: ColorName.optional(),
  lines: z.int().positive().optional(),
  align: z.enum(['start', 'center', 'end']).optional(),
});

const ImageNode = z.object({
  type: z.literal('image'),
  source: TextValue,
  fit: z.enum(['cover', 'contain']),
  aspect: z.number().positive().optional(),
  width: z.number().positive().optional(),
  radius: RadiusName.optional(),
  scrim: z.literal(true).optional(),
  grow: z.literal(true).optional(),
});

const ProgressNode = z.object({
  type: z.literal('progress'),
  value: NumberValue,
  color: ColorName.optional(),
  track: ColorName.optional(),
});

const SpacerNode = z.object({ type: z.literal('spacer'), size: SpaceName.optional() });

const MarkNode = z.object({ type: z.literal('mark'), size: z.number().positive() });

const LinkNode = z.object({
  type: z.literal('link'),
  href: TextValue,
  get child() {
    return WidgetNode;
  },
});

const EachNode = z.object({
  type: z.literal('each'),
  of: Path,
  limit: z.int().positive().optional(),
  get child() {
    return WidgetNode;
  },
});

const WhenNode = z.object({
  type: z.literal('when'),
  test: Path,
  get child() {
    return WidgetNode;
  },
  get otherwise() {
    return WidgetNode.optional();
  },
});

/** One node of a widget's layout, as every interpreter (SwiftUI, Glance, the
 * web) reads it. */
export const WidgetNode = z.discriminatedUnion('type', [
  StackNode,
  TextNode,
  ImageNode,
  ProgressNode,
  SpacerNode,
  MarkNode,
  LinkNode,
  EachNode,
  WhenNode,
]);
export type WidgetNode = z.infer<typeof WidgetNode>;
export type StackNode = z.infer<typeof StackNode>;
export type TextNode = z.infer<typeof TextNode>;
export type ImageNode = z.infer<typeof ImageNode>;
export type ProgressNode = z.infer<typeof ProgressNode>;
export type LinkNode = z.infer<typeof LinkNode>;
export type EachNode = z.infer<typeof EachNode>;
export type WhenNode = z.infer<typeof WhenNode>;

/** The sizes a widget can be placed at. Android offers `small`, `medium` and
 * `large`; the three accessory families are the iPhone Lock Screen's. */
export const Family = z.enum([
  'small',
  'medium',
  'large',
  'extraLarge',
  'circular',
  'rectangular',
  'inline',
]);
export type Family = z.infer<typeof Family>;

/** One family's layout: `href` is where a tap anywhere on the widget goes, the
 * only target a small widget can have on iOS. */
export const FamilyTemplate = z.object({
  href: TextValue.optional(),
  background: ColorName.optional(),
  content: WidgetNode,
});
export type FamilyTemplate = z.infer<typeof FamilyTemplate>;

/** A widget's name and description in the system's widget gallery, by locale. */
export const Gallery = z.object({
  name: z.record(z.string(), z.string()),
  description: z.record(z.string(), z.string()),
});
export type Gallery = z.infer<typeof Gallery>;

export const WidgetTemplate = z.object({
  kind: z.string().regex(/^[a-z][a-z0-9-]*$/),
  gallery: Gallery,
  families: z.partialRecord(Family, FamilyTemplate),
});
export type WidgetTemplate = z.infer<typeof WidgetTemplate>;

const TypeStyle = z.object({
  size: z.number().positive(),
  weight: z.int().min(100).max(900),
  lineHeight: z.number().positive(),
  tracking: z.number(),
  uppercase: z.boolean(),
});
export type TypeStyle = z.infer<typeof TypeStyle>;

const ScrimStop = z.object({
  at: z.number().min(0).max(1),
  alpha: z.number().min(0).max(1),
});

/** The values a template's names stand for, so no interpreter hardcodes a
 * colour or a size. Colours are `#rrggbb`, `#rrggbbaa` or `rgba()`; lengths are
 * points (iOS) and dp (Android). */
export const Tokens = z.object({
  colors: z.record(z.string(), z.string()),
  space: z.record(SpaceName, z.number().nonnegative()),
  radius: z.record(RadiusName, z.number().nonnegative()),
  type: z.record(TextRole, TypeStyle),
  scrim: z.array(ScrimStop).min(2),
});
export type Tokens = z.infer<typeof Tokens>;

export const TEMPLATE_VERSION = 1;

/** Everything the native side needs to draw every widget, written once at
 * build time. */
export const TemplateBundle = z.object({
  version: z.literal(TEMPLATE_VERSION),
  tokens: Tokens,
  widgets: z.array(WidgetTemplate),
});
export type TemplateBundle = z.infer<typeof TemplateBundle>;

/** What the app (or the server) hands a widget: its data, already localized,
 * with images as a file name in the shared `images/` folder or an http(s) URL. */
export const WidgetData = z.object({
  version: z.literal(TEMPLATE_VERSION),
  kind: z.string(),
  updatedAt: z.iso.datetime({ offset: true }),
  data: z.record(z.string(), z.unknown()),
});
export type WidgetData = z.infer<typeof WidgetData>;
