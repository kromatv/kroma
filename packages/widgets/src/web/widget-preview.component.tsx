import { style } from '@kromatv/ui/kit';
import { fonts } from '@kromatv/ui/tokens/typography';
import { Pressable, View, type ViewStyle } from 'react-native';
import { resolveFamily } from '../resolve/resolve';
import type { Family, TemplateBundle } from '../template/schema';
import { FRAMES, isAccessory } from './frames';
import { ink, type Paint } from './ink';
import { NodeView } from './node-view.component';
import { FILL, filling } from './placement';

export type WidgetPreviewProps = {
  bundle: TemplateBundle;
  kind: string;
  family: Family;
  /** The widget's data, as `publish` would write it. */
  data: unknown;
  /** Turns an image `source`, a file name in the shared images folder, into a
   * URL the page can load. Sources are used as they are when left out. */
  imageUrl?: (source: string) => string;
  /** Called with the target of a tap: a link's, or the widget's own. */
  onOpen?: (href: string) => void;
};

function asIs(source: string): string {
  return source;
}

function ignore(): undefined {
  return undefined;
}

const CLIP = style({ overflow: 'hidden' });

function frameStyle(family: Family, background: string | undefined, paint: Paint): ViewStyle {
  const { width, height, radius } = FRAMES[family];
  const fill = background && !paint.vibrant ? ink(background, paint) : undefined;
  return { width, height, borderRadius: radius, backgroundColor: fill };
}

function paintFor({ bundle, family, imageUrl, onOpen }: Readonly<WidgetPreviewProps>): Paint {
  return {
    tokens: bundle.tokens,
    vibrant: isAccessory(family),
    font: fonts.ui,
    imageUrl: imageUrl ?? asIs,
    open: onOpen ?? ignore,
  };
}

/** A widget drawn as the phone would draw it, at the family's iPhone size: the
 * web interpreter, for the kit and for screenshots. Draws nothing when the
 * bundle has no such widget or family. */
export function WidgetPreview(props: Readonly<WidgetPreviewProps>) {
  const { bundle, kind, family, data } = props;
  const template = bundle.widgets.find((widget) => widget.kind === kind)?.families[family];
  if (!template) {
    return null;
  }
  const { href, background, content } = resolveFamily(template, data);
  const paint = paintFor(props);
  const body = <NodeView node={content} paint={paint} place={filling(content, paint.tokens)} />;
  return (
    <View style={[CLIP, frameStyle(family, background, paint)]}>
      {href ? (
        <Pressable role="link" onPress={() => paint.open(href)} style={FILL}>
          {body}
        </Pressable>
      ) : (
        body
      )}
    </View>
  );
}
