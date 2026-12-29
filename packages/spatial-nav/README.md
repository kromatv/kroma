# @kromatv/spatial-nav

The focus tree a D-pad walks. A dependency-free engine that owns registration,
sibling order, directional resolution and single-owner focus, plus the React
binding `@kromatv/ui`'s `<Focusable>`, rails and grid are built on.

This replaces `react-tv-space-navigation@6.0.0-beta1` and the `@bam.tech/lrud`
tree underneath it.

The conformance suite in `src/*.test.ts` came first and is the specification the
engine was written against.

## Why replace it

The old package is a dormant beta. `latest` points at a beta, nothing has shipped
in over a year, and the three defects that bite here all sit in the layer this
repo leans on hardest:

- **`registerNode` throws on a duplicate id.** LRUD raises
  `Node with an ID of <id> has already been registered`, and the virtualized
  list registers its nodes from two effects that cannot see each other. When both
  run in one commit the second re-registers the tail, the throw aborts the
  `forEach` that was registering the rest, and the remaining nodes never exist.
  Focus then lands on nodes that are not there and blurs never fire. That is the
  many-tiles-lit bug, and it is what `patches/` used to carry.
- **A recycled React key collides.** `getRange` can return more items than the
  modulus the key is taken against, so two indices share a key, React refuses to
  reconcile them, and the mounted tile count climbs without bound as the row is
  walked.
- **A node cannot declare its index.** LRUD's `registerNode` takes one;
  `SpatialNavigationNode` does not pass it. Siblings are therefore ordered by
  registration alone, so a tile that unmounts and remounts at the head of a
  sliding window registers last, and walking left dies at the window's edge. The
  rails work around it by growing and never shrinking, which is the mounting cost
  virtualisation was supposed to remove.

Owning the engine ended the patch file, which carried the idempotence fix, the
key fix, and the `freeScrollFraction` prop the grid's wheel scrolling needs.
`react-tv-space-navigation` is gone from every manifest.

## The two entry points

```ts
import { SpatialNavigator, Directions } from '@kromatv/spatial-nav';        // the engine
import { NavigatorRoot, NavigatorItem } from '@kromatv/spatial-nav/react';  // the binding
```

The engine imports nothing. It is a plain class over a tree of ids, so the whole
of the behaviour below is testable in the `node` vitest project with no DOM, no
React and no React Native. `./react` is the only half that renders anything.

## The API map

| `react-tv-space-navigation` | `@kromatv/spatial-nav` |
| --- | --- |
| `SpatialNavigation.configureRemoteControl({ remoteControlSubscriber, remoteControlUnsubscriber })` | `<RemoteProvider value={{ subscribe }}>` |
| `Directions` (a TS enum, used as a type) | `Directions` (a const object) + `type Direction` |
| `SpatialNavigationRoot isActive onDirectionHandledWithoutMovement` | `<NavigatorRoot active onEdge>` |
| `SpatialNavigationNode orientation alignInGrid onActive onInactive` | `<NavigatorNode orientation alignInGrid index onActive onInactive>` |
| `SpatialNavigationView direction alignInGrid style` | `<NavigatorView direction alignInGrid style>` |
| `SpatialNavigationFocusableView onSelect onFocus onBlur style viewProps` | `<NavigatorItem onSelect onLongSelect onFocus onBlur index preferred style viewProps>` |
| `SpatialNavigationNodeRef` | `NodeHandle` |
| `DefaultFocus enable` | `<DefaultFocus enable>` |
| `useLockSpatialNavigation()` | `useLockNavigator()` |
| `SpatialNavigationDeviceTypeProvider` | `<PointerDeviceProvider>` |
| `SpatialNavigationVirtualizedGrid` | not provided, see below |
| `SpatialNavigationVirtualizedListRef` | not provided, see below |
| `SpatialNavigationScrollView` | not provided, never used here |
| `SpatialNavigationVirtualizedList` | not provided, never used here |
| `useSpatialNavigatorFocusableAccessibilityProps` | folded into `<NavigatorItem>` |

`useNavigatorItem(options)` is `<NavigatorItem>` for a component that draws its
own view: spread `view` on it, read `state`, and put what it draws under
`<NavigatorItemScope value={id}>`. The kit's `<Focusable>` does, which saves a
component per control.

The engine underneath, which the old package never exposed:

```ts
const nav = new SpatialNavigator();

nav.registerNode('tile', { parent: 'row', index: 0, focusable: true, onFocus, onBlur });
nav.unregisterNode('tile');

nav.focus('tile');        // true when the focus landed
nav.handle('right');      // true when the focus moved
nav.focusedId;            // the one id holding it, or null
nav.lock(); nav.unlock(); // counted
nav.onEdge = (direction) => {};
```

## What deliberately differs

**Registration is idempotent.** Registering a held id again is a no-op and never
a throw; the first registration stands, whatever the second one declares.
Unregistering an id the navigator does not hold is a no-op too. No call site
should have to track what it already registered, which is exactly what the patch
had to add.

**A node can declare its index.** `index` is its slot among its siblings;
omitted, the node is appended after the highest index declared so far, and a tie
is broken by registration order. A rail can then unmount its head tile and mount
it again later without losing leftward navigation, so a rail can shrink as well
as grow.

**`onActive` and `onInactive` are symmetric.** A node is active while it lies on
the path from the root to the focused node, and the callbacks fire on every
transition in both directions. The old package's `onActive` was monotone
(walking right fired per tile, walking back left fired nothing), which is why the
rails carry a `<FocusReporter>` context instead of using it. They no longer have
to.

**A lock gates the engine, not a subscription.** `lock()` counts, and while the
count is above zero `handle()` refuses every direction and `onEdge` stays quiet.
Imperative `focus()` is unaffected: a lock stops the remote, not the app.
`<NavigatorRoot active={false}>` is one more lock, so `active` and
`useLockNavigator` compose instead of being two half-overlapping mechanisms.
Unlocking a navigator that is not locked clamps at zero rather than going
negative.

**OK can be held.** A node that `holds` turns a press into two halves: `enter`
starts it and `release` selects, unless OK stayed down for half a second, in
which case `onLongSelect` runs and the release is swallowed. A platform that
times the hold itself (tvOS's `longSelect`) posts `hold` instead. A node without
a hold selects on `enter`, as it always did, so only a control that has
something to do on a hold pays for one. On the browser targets a pointer held
on a `<NavigatorItem>` for the same half second long-selects it too, moves the
ring onto it, and swallows the click its release makes.

**`Directions` is a const object, not a TS enum.** `Directions.LEFT` still reads
the same, and the type is `Direction`.

**One flag turns a container into a grid.** `alignInGrid` on the vertical
container is enough; the rows do not also need LRUD's `useMeForIndexAlign`. When
the aligned index has no node in the row being entered, the nearest lower index
takes the focus.

**One flag makes a container walk by place.** A container enters its next
child at the child that one was last left on, which is right for a menu and
wrong for a page of rails that each scroll on their own: after three steps
right, Down lands on the first tile of the rail below. `spatial` on the
container lands the move on the focusable nearest on screen to the one it
leaves, the one facing it and, among several, the one whose centre is closest.
Each `<NavigatorItem>` says where it shows: in a browser by asking its element,
since react-native-web answers a measure a tick later, and elsewhere by
measuring its view in the window. An item that cannot say yet (not laid out, or
a platform that answers a measure later) is skipped, and when the item being
left cannot say, the order of the tree decides as before. `<FocusScroll>` in `@kromatv/ui` puts its rows under a
spatial node.

**One flag makes an item the way in.** `preferred` on a `<NavigatorItem>` makes
it where a move into its container lands, from wherever the move comes: before
the child the container was last left on, and before the nearest one under a
spatial container, and whether it is a child of the container or stands alone in
a slot of it, as the tiles of a rail do. Inside the container it is walked past
like any other. It is how a tablist is entered on its selected tab, so arriving
never turns the page.

**One flag makes a container remember.** A hidden `<Activity>` cleans up the
effects under it, so every node of a hidden page leaves the tree, and the memory
of where each container was left goes with them. `resumes` on a
`<NavigatorNode>` keeps the path from the node to the control that last held the
focus (`onFocusInside` reports it), and asks for that control again when the
node registers a second time. A control that is gone by then gives way to its
row, then to the container above it. It is how Back on a television lands on the
title that was opened.

**Registration order does not have to match the tree.** A node registered under a
parent that does not exist yet is held and attached when the parent arrives,
because React runs a child's mount effect before its parent's. A held node that
is unregistered before its parent arrives is dropped.

**The focus never vanishes.** Unregistering the focused node blurs it and hands
the focus to the sibling before it, else the one after it, else up the tree.
`focusedId` is null only when nothing focusable is left.

**Nothing is virtualised here.** `SpatialNavigationVirtualizedGrid` and its list
were the old package's own windowing, translation and scroll animation, and the
grid in `@kromatv/ui` already wraps them in a clip, a column calculation and a
wheel gesture. That belongs in the kit's `<VirtualGrid>`, against this engine's
`index`, rather than in the navigator. The `freeScrollFraction` prop the patch
adds goes with it.

## The conformance suite

| File | What it pins |
| --- | --- |
| `navigator.registration.test.ts` | idempotent register and unregister, deferred parents |
| `navigator.order.test.ts` | sibling order, declared index, a remounted head tile |
| `navigator.direction.test.ts` | left/right/up/down, rows, grids, edges, the edge listener |
| `navigator.focus.test.ts` | one owner, blur before focus, select, the active path |
| `navigator.lifecycle.test.ts` | where the focus goes when its node is unregistered |
| `navigator.lock.test.ts` | the counted lock |
| `navigator.hold.test.ts` | OK held: a select on release, a long select after half a second or on `hold` |
| `resume-focus.test.tsx` | a hidden page shown again, and the focus back where it was left |
| `react.test.tsx` | the binding: tree order, one lit tile, a growing row, the lock hook |

Count, not identity, is the assertion that matters in the focus tests. The bug
that made this package necessary painted a ring on many tiles at once, and every
one of those tiles individually believed it was right.
