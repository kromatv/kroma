import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useUnderBar } from '#mobile/lib/bar-room.hook';

export interface FormScrollProps {
  children: ReactNode;
  style: StyleProp<ViewStyle>;
}

/** The fields of a page, scrolling under the bar and above the keyboard: a tap
 *  on a control works while one is typed in. `style` lays its content out. */
export function FormScroll({ children, style }: Readonly<FormScrollProps>) {
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1 }}
    >
      <ScrollView
        {...useUnderBar()}
        contentContainerStyle={style}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
