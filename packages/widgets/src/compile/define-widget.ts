import { oneNode, type WidgetChildren } from '../jsx/children';
import {
  type Family,
  type FamilyTemplate,
  type Gallery,
  TEMPLATE_VERSION,
  TemplateBundle,
  type TextValue,
  type Tokens,
  type WidgetTemplate,
} from '../template/schema';
import { unknownColors } from './colors-used';

/** One size of a widget: its layout, and where a tap anywhere on it goes. */
export type FamilyDefinition = {
  href?: TextValue;
  background?: string;
  render: () => WidgetChildren;
};

/** A widget as its author writes it, before it is compiled to a template. */
export type WidgetDefinition = {
  kind: string;
  gallery: Gallery;
  families: Partial<Record<Family, FamilyDefinition>>;
};

/** Declares a widget; the identity function, there for the types. */
export function defineWidget(definition: WidgetDefinition): WidgetDefinition {
  return definition;
}

function compileFamily({ render, ...rest }: FamilyDefinition): FamilyTemplate {
  return { ...rest, content: oneNode(render()) };
}

/** Runs every family's layout once and keeps the tree it returns. */
export function compileWidget(definition: WidgetDefinition): WidgetTemplate {
  const families = Object.fromEntries(
    Object.entries(definition.families).map(([family, def]) => [family, compileFamily(def)]),
  );
  return { kind: definition.kind, gallery: definition.gallery, families };
}

/** The file the native interpreters load, checked against the wire schema and
 * against the tokens it names, so a typo fails the build and not a widget. */
export function compileBundle(
  definitions: readonly WidgetDefinition[],
  tokens: Tokens,
): TemplateBundle {
  const bundle = TemplateBundle.parse({
    version: TEMPLATE_VERSION,
    tokens,
    widgets: definitions.map(compileWidget),
  });
  const missing = unknownColors(bundle);
  if (missing.length) {
    throw new Error(`widget templates name colours the tokens lack: ${missing.join(', ')}`);
  }
  return bundle;
}
