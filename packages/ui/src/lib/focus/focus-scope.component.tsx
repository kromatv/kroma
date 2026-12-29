import { createFocusServices } from './focus-services';
import { FocusServicesProvider, useFocusServicesParent } from './focus-services-context';
import { InputGateProvider, useInputGate } from '../input/input-gate';
import { InputSourceProvider, useInputSourceParent } from '../input/input-source';

import type { Direction } from '@kromatv/spatial-nav';
import {
  NavigatorView,
  type NodeHandle,
  RemoteProvider,
  useLockNavigator,
} from '@kromatv/spatial-nav/react';
import { type ReactNode, type Ref, useEffect, useState } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import { useDirection } from '../language/direction';
import { createFocusEntry, FocusEntryProvider } from './focus-entry';
import { FocusLiftHost, GROUNDED, LIFTED } from './focus-lift';
import {
  PlatformFocusProvider,
  PlatformHoldsProvider,
  usePlatformFocusHost,
} from './focus-platform';
import { FocusPresenceProvider, useInsideFocusScope } from './focus-presence';
import { useRemoteBridge } from './focus-remote.hook';
import { FocusRoot } from './focus-root.component';
import { flat } from './nav-style';

interface FocusScopeProps {
  children: ReactNode;
  /** Applied to the screen's own box; the web root renders no element (see focus-root). */
  style?: StyleProp<ViewStyle>;
}

interface ScreenScopeProps extends FocusScopeProps {
  /** Names the SCREEN inside a scope that outlives it (e.g. persistent nav
   *  chrome), so it re-decides where focus opens on each arrival instead of on
   *  its own mount. Omit for the usual case: one scope per screen. */
  entryKey?: string | number;
  /**
   * Mount this scope's remote transports. Default true; a scope that reuses
   * another root's passes `false`: the event bridge fans to every registered
   * navigator, so a second one would deliver each press twice. An
   * `<OverlayHost>` dialog reuses the screen's, a `<Modal>`-backed one is in
   * its own view controller and needs its own. Reusing means leaving the
   * platform focus behind as well; see {@link FocusRootProps.keyHost}.
   */
  bridge?: boolean;
  /** Whether this scope answers the remote. See {@link FocusRootProps.active}. */
  active?: boolean;
}

interface FocusGroupProps extends FocusScopeProps {
  /** A remote press while the focus is inside this group, before the navigator moves: return true to keep it. */
  onKey?: (direction: Direction) => boolean;
}

interface FocusRegionProps extends FocusGroupProps {
  ref?: Ref<NodeHandle>;
}

interface FocusColumnProps extends FocusGroupProps {
  grid?: boolean;
}

/** A dialog mounts one over the screen that opened it, which {@link useLockFocusBehind} locks. The
 * claim runs during render, so the dialog's `autoFocus` takes the ring before the screen
 * underneath decides. */
function FocusScopeHost({
  children,
  style,
  entryKey,
  bridge = true,
  active = true,
}: Readonly<ScreenScopeProps>) {
  const platform = usePlatformFocusHost();
  // Read inside the bridge, as hooks cannot be conditional. The bridge also hears what is typed on
  // the platform's keyboard, and posting it would walk the ring behind it.
  const remote = bridge && platform.owner !== 'platform';
  useRemoteBridge(remote);
  // A replacement screen gets a fresh claim before its children render.
  const [claim, setClaim] = useState(() => ({ key: entryKey, entry: createFocusEntry() }));
  if (claim.key !== entryKey) {
    setClaim({ key: entryKey, entry: createFocusEntry() });
  }
  const { entry } = claim;
  return (
    // Lets a control exist outside any scope, on a phone or a plain web page.
    <FocusEntryProvider value={entry}>
      <FocusPresenceProvider value={true}>
        <PlatformFocusProvider value={platform.host}>
          <FocusRoot
            style={style}
            active={active}
            bridge={remote}
            keyHost={platform.owner === null}
            onEdge={platform.onEdge}
          >
            <PlatformHoldsProvider value={platform.owner === 'platform'}>
              {children}
            </PlatformHoldsProvider>
          </FocusRoot>
        </PlatformFocusProvider>
      </FocusPresenceProvider>
    </FocusEntryProvider>
  );
}

function FocusScope(props: Readonly<ScreenScopeProps>) {
  const parent = useFocusServicesParent();
  const input = useInputGate();
  const source = useInputSourceParent();
  const [owned] = useState(() =>
    parent ? null : createFocusServices(true, input, source ?? undefined),
  );
  const services = parent ?? owned;
  if (!services) {
    throw new Error('Focus scope requires its owning host');
  }
  useEffect(() => services.source.retain(), [services]);
  return (
    <FocusServicesProvider value={services}>
      <InputGateProvider value={services.input}>
        <InputSourceProvider value={services.source}>
          <RemoteProvider value={services.remote}>
            <FocusScopeHost {...props} />
          </RemoteProvider>
        </InputSourceProvider>
      </InputGateProvider>
    </FocusServicesProvider>
  );
}

/**
 * Locks the navigator this component sits in out of the remote while `active`.
 * Called from OUTSIDE the scope it protects, so it locks the screen rather
 * than the dialog opened over it.
 */
function useLockFocusBehind(active: boolean): void {
  const { lock, unlock } = useLockNavigator();
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    lock();
    // The navigator counts locks, so overlapping surfaces unlock in any order.
    return unlock;
  }, [active, lock, unlock]);
}

/**
 * A group of controls that belong together on one line: the nav bar, a
 * hero's buttons, a rail. The navigator moves between groups vertically and
 * inside a group horizontally; nothing measures anything, the shape comes
 * from the tree.
 */
function FocusRegion({ children, style, onKey, ref }: Readonly<FocusRegionProps>) {
  const rightToLeft = useDirection() === 'rtl';
  // Without a navigator there is none to register with, and asking throws: the row is a plain
  // view, so a dialog's actions render in an app with no spatial navigation.
  if (!useInsideFocusScope()) {
    return <View style={flat(style)}>{children}</View>;
  }
  return (
    <FocusLiftHost>
      {(held) => (
        // Rows are separate stacking contexts, so the row lifts itself. No wrapper: one would
        // collapse the row.
        <NavigatorView
          ref={ref}
          direction="horizontal"
          rightToLeft={rightToLeft}
          onKey={onKey}
          style={flat([style, held ? LIFTED : GROUNDED])}
        >
          {children}
        </NavigatorView>
      )}
    </FocusLiftHost>
  );
}

/**
 * A group of controls stacked one above the other: a list of servers, an
 * on-screen keyboard. `grid` makes a stack of `<FocusRegion>` rows behave as a
 * grid: without it, moving down lands on each row's last-focused key (Down
 * from T lands on A); with it, the navigator keeps the column position.
 */
function FocusColumn({ children, style, grid = false, onKey }: Readonly<FocusColumnProps>) {
  if (!useInsideFocusScope()) {
    return <View style={flat(style)}>{children}</View>;
  }
  return (
    <FocusLiftHost>
      {(held) => (
        <NavigatorView
          direction="vertical"
          alignInGrid={grid}
          onKey={onKey}
          style={flat([style, held ? LIFTED : GROUNDED])}
        >
          {children}
        </NavigatorView>
      )}
    </FocusLiftHost>
  );
}

export type { FocusColumnProps, FocusGroupProps, FocusScopeProps, ScreenScopeProps };
export { FocusColumn, FocusRegion, FocusScope, useLockFocusBehind };
