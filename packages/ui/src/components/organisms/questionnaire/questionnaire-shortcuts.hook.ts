import { useEffect, useEffectEvent, useRef } from 'react';
import type { View } from 'react-native';
import { holdsCaret, webDocument } from '#ui/lib/dom/dom';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import type { QuestionnaireShortcuts } from './questionnaire-context';
import { placeOf } from './questionnaire-keys';

function holdsFocus(frame: View | null): boolean {
  const focused = webDocument()?.activeElement;
  return frame instanceof Node && focused instanceof Node && frame.contains(focused);
}

function ignored(event: KeyboardEvent): boolean {
  return (
    event.defaultPrevented ||
    event.repeat ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    holdsCaret(webDocument()?.activeElement ?? null)
  );
}

interface ShortcutTarget {
  mode: QuestionnaireShortcuts | undefined;
  values: readonly string[];
  engaged: () => boolean;
  pick: (value: string) => void;
}

/** While the focus is on one of the questionnaire's controls, a choice's key
 *  picks it. Browser targets only: elsewhere the choices are rows the remote
 *  walks. */
function useQuestionnaireShortcuts({ mode, values, engaged, pick }: ShortcutTarget): void {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (mode === undefined || !engaged() || ignored(event)) {
      return;
    }
    const value = values[placeOf(mode, event.key)];
    if (value === undefined) {
      return;
    }
    event.preventDefault();
    pick(value);
  });

  useEffect(() => {
    const document = webDocument();
    if (!document || mode === undefined) {
      return undefined;
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mode]);
}

/** The Root's box, and whether the focus is inside it. */
function useFrame() {
  const frame = useRef<View>(null);
  const engaged = useStableCallback(() => holdsFocus(frame.current));
  return { frame, engaged };
}

export { useFrame, useQuestionnaireShortcuts };
