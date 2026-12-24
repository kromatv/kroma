import { type NativeModule, requireOptionalNativeModule } from 'expo';
import { z } from 'zod';

/** One line of the menu a long press on the app's icon opens. `target` is what
 *  the app is handed back once the line is pressed. */
export interface IconShortcut {
  id: string;
  title: string;
  subtitle: string | null;
  icon: 'play' | 'search' | 'bookmark' | 'download';
  target: string;
}

type ShortcutEvents = { onPress: () => void };

declare class IconShortcutsNativeModule extends NativeModule<ShortcutEvents> {
  set(shortcuts: readonly IconShortcut[]): Promise<void>;
  takePressed(): unknown;
}

const Target = z.string().nonempty();

const native = requireOptionalNativeModule<IconShortcutsNativeModule>('IconShortcuts');

/** Replaces the lines the system shows, in the order given; an empty list
 *  removes them. The system keeps them while the app is closed. Does nothing on
 *  a build without the native half. */
export async function setIconShortcuts(shortcuts: readonly IconShortcut[]): Promise<void> {
  await native?.set(shortcuts);
}

/** Hands `answer` the target of each line pressed, the one that launched the
 *  app included, each once. Returns the way to stop. */
export function answerIconShortcuts(answer: (target: string) => void): () => void {
  if (!native) {
    return () => undefined;
  }
  const answerPressed = () => {
    const pressed = Target.safeParse(native.takePressed());
    if (pressed.success) {
      answer(pressed.data);
    }
  };
  const subscription = native.addListener('onPress', answerPressed);
  answerPressed();
  return () => subscription.remove();
}
