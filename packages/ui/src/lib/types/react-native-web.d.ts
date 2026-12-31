// Props react-native-web adds to the React Native surface. They are no-ops on
// Apple TV and Android TV, which ignore unknown props.

import 'react-native';

declare module 'react-native' {
  interface ViewProps {
    /** Rendered as `data-*` attributes. */
    dataSet?: Record<string, string | number | undefined> | undefined;
    tabIndex?: number | undefined;
    dir?: 'ltr' | 'rtl' | undefined;
    /** Physical-keyboard key handling; react-native-web forwards it to the
     *  element, and DOM events bubble to it from any focused child. */
    onKeyDown?: ((event: KeyboardBubble) => void) | undefined;
    /** Where a browser moves the focus to what is pressed, unless prevented. */
    onMouseDown?: ((event: { preventDefault: () => void }) => void) | undefined;
    onClick?: ((event: { stopPropagation: () => void }) => void) | undefined;
    /** The secondary button, or a touch held, where the browser offers its own menu. */
    onContextMenu?: ((event: SecondaryPress) => void) | undefined;
    /** The active-row wiring of the aria-activedescendant listbox pattern. */
    'aria-activedescendant'?: string | undefined;
    /** The list a combobox entry opens, by its `nativeID`. */
    'aria-controls'?: string | undefined;
    'aria-multiselectable'?: boolean | undefined;
  }
}

/** The slice of react-native-web's keyboard event the kit reads. */
interface KeyboardBubble {
  nativeEvent: { key: string };
  preventDefault: () => void;
  stopPropagation: () => void;
}

/** The slice of a browser's `contextmenu` event the kit reads: where it landed, in
 *  viewport coordinates. */
interface SecondaryPress {
  nativeEvent: { clientX: number; clientY: number };
  preventDefault: () => void;
}
