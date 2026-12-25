// The only forked part of <FocusScope>. A full-screen transparent Pressable holds the platform's
// focus: `TVFocusGuideView autoFocus` became a guide over the whole screen and caught any press
// without a target.

import { NavigatorRoot, NavigatorView } from '@kromatv/spatial-nav/react';
import type { ReactNode } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import { style } from '#ui/core';
import { useRemoteHostProps } from './focus-remote.hook';
import { FocusShield } from './focus-shield.component';
import { KeyHost } from './key-host.component';
import { flat } from './nav-style';
import { NativeFocusProvider, useNativeFocusHost } from './native-focus';

export interface FocusRootProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Whether this navigator answers the remote at all. False for a scope that
   *  is mounted but not in play - a parked sheet, say - whose nodes must stay
   *  registered, in the order they registered, without taking presses meant for
   *  something else. */
  active?: boolean;
  /** Whether to draw the key host below. False while a platform chrome owns the
   *  television's focus, which is Apple TV's search screen and nothing else
   *  (see focus-platform), and false wherever `bridge` is. */
  keyHost?: boolean;
  /** Whether this root carries the Android key transport. Default true; false
   *  for a scope that reuses another root's, whose second host would deliver
   *  each press again on the way up. See {@link ScreenScopeProps.bridge}. */
  bridge?: boolean;
  /** A direction the navigator handled with nothing to move to. */
  onEdge?: (direction: string) => void;
}

export function FocusRoot({
  children,
  style: rootStyle,
  active = true,
  keyHost = true,
  bridge = true,
  onEdge,
}: Readonly<FocusRootProps>) {
  // Android sends keys to the focused view, so they arrive on the host below. Empty elsewhere.
  const hostProps = useRemoteHostProps(bridge);
  const native = useNativeFocusHost(!bridge);
  const free = !native.held;
  return (
    <NavigatorRoot active={active} onEdge={onEdge}>
      <NativeFocusProvider value={native.host}>
        {/* A press reaches the app only while something in it holds the platform's focus, and
            Pressable is what this fork makes focusable. Gone under a platform chrome, whose field
            the television must be able to focus, and without a transport, where Android would send
            the remote to a host nobody listens to. */}
        {/* On Android `topKeyDown` bubbles from the view with the platform's focus, which leaves
            the host after the first press, so their common ancestor listens. It must be the only
            one on that path, or a press arrives twice. */}
        <View style={FILL} {...hostProps}>
          {keyHost && bridge ? <KeyHost free={free} /> : null}
          <FocusShield shielded={keyHost} style={FILL}>
            <NavigatorView direction="vertical" style={flat([FILL, rootStyle])}>
              {children}
            </NavigatorView>
          </FocusShield>
        </View>
      </NativeFocusProvider>
    </NavigatorRoot>
  );
}

const FILL = style({ flex: true });
