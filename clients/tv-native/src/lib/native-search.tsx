// Apple TV only: its own keyboard hears the Siri Remote while a `UISearchController` is on screen,
// and a keyboard drawn here would lose the only voice input there is.

import type { SearchShell, SearchShellProps } from '@kromatv/tv';
import { type FocusDirection, useFocusServices, usePlatformFocus } from '@kromatv/ui/kit';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { type NativeSearchFocus, NativeSearchView } from '../../modules/native-search';

/** Nothing is drawn until tvOS says how much room its keyboard leaves. */
interface Area {
  width: number;
  height: number;
}

function PlatformSearch({ value, onChange, placeholder, children }: Readonly<SearchShellProps>) {
  const { remote } = useFocusServices();
  const [area, setArea] = useState<Area>({ width: 0, height: 0 });
  const [owner, setOwner] = useState<NativeSearchFocus>('platform');

  const onLayoutResults = ({ nativeEvent }: { nativeEvent: Area }) =>
    setArea((current) =>
      current.width === nativeEvent.width && current.height === nativeEvent.height
        ? current
        : { width: nativeEvent.width, height: nativeEvent.height },
    );

  const onChangeText = ({ nativeEvent }: { nativeEvent: { text: string } }) =>
    onChange(nativeEvent.text);

  // The platform moved the focus with this press, so the navigator is handed it now: else the ring
  // only shows on the next one.
  const onFocusOwner = ({
    nativeEvent,
  }: {
    nativeEvent: { owner: NativeSearchFocus; heading: string };
  }) => {
    setOwner(nativeEvent.owner);
    if (nativeEvent.owner === 'app' && isDirection(nativeEvent.heading)) {
      remote.postRemoteDirection(nativeEvent.heading);
    }
  };

  // A press with no move left, up or left of the top row, goes back to the keyboard.
  const onEdge = (direction: FocusDirection) => {
    if (direction === 'up' || direction === 'left') {
      setOwner('platform');
    }
  };

  usePlatformFocus(owner, onEdge);

  if (!NativeSearchView) {
    return null;
  }

  return (
    <NativeSearchView
      style={{ flex: 1 }}
      placeholder={placeholder}
      text={value}
      focus={owner}
      onChangeText={onChangeText}
      onFocusOwner={onFocusOwner}
      onLayoutResults={onLayoutResults}
    >
      {/* An explicit size: the views are laid out here, then moved into the search controller's
          smaller one. */}
      {area.width > 0 ? (
        <View style={{ width: area.width, height: area.height, paddingHorizontal: EDGE }}>
          {children({ width: area.width - EDGE * 2, height: area.height })}
        </View>
      ) : null}
    </NativeSearchView>
  );
}

const DIRECTIONS: ReadonlySet<string> = new Set(['up', 'down', 'left', 'right']);

function isDirection(heading: string): heading is FocusDirection {
  return DIRECTIONS.has(heading);
}

const appleSearchShell: SearchShell = {
  available: () => NativeSearchView !== null,
  Shell: PlatformSearch,
};

/** The chrome for whichever television this build is running on, or null to keep
 * the shared on-screen keyboard. */
export const nativeSearchShell: SearchShell | null =
  Platform.OS === 'ios' ? appleSearchShell : null;

// tvOS leaves the overscan edge to the app: its own field sits 80pt in, and the scroller adds the
// last 20.
const EDGE = 60;
