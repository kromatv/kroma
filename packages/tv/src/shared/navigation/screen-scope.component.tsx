import { Feature, useFlag } from '@kromatv/core/react';
import {
  ConfirmHost,
  FocusScope,
  FocusScreen,
  type NodeHandle,
  type ScreenMotion,
  useSettledValue,
} from '@kromatv/ui/kit';
import { Activity, type ComponentType, useMemo, useRef } from 'react';
import { HomeConsentPrompt } from '#tv/shared/home-reach/home-consent-prompt.component';
import { UrgentNoticePrompt } from '#tv/shared/notifications/urgent-notice-prompt.component';
import { EntryNav } from './entry-nav.component';
import { PageCtx } from './focus-places';
import { ScreenGlide } from './screen-glide.component';
import type { Scene } from './move-stages';
import { mounted, type StackEntry } from './nav-stack';
import type { TvChrome, TvScreens } from './router';

/** One screen that is mounted, and what the television shows of it. */
export interface DrawnScreen {
  entry: StackEntry;
  /** `ready`: made whole, and not on the television yet. `left`: still drawn, for as long as the
   *  move away from it lasts. */
  as: 'front' | 'left' | 'ready' | 'kept';
}

/** The mounted screens that share one focus scope, and the chrome over the one
 *  in front. */
export interface ScreenGroup {
  key: string;
  /** Whether one of them has the television. */
  shown: boolean;
  /** The one its scope shows, or will when it has the television again. */
  front: StackEntry;
  screens: readonly DrawnScreen[];
  layers: readonly TvChrome[];
}

const CHROME = 'chrome';

/** The longest a move between two screens takes once the next one is drawn, in ms. */
const MOVES_MS = 420;

function drawnAs(entry: StackEntry, { stack, front, left }: Scene): DrawnScreen['as'] {
  if (entry === front) {
    return 'front';
  }
  if (entry === left) {
    return 'left';
  }
  return entry === stack.top ? 'ready' : 'kept';
}

function drawnIn({ stack, left }: Scene): readonly StackEntry[] {
  const kept = mounted(stack);
  const entries = left && !kept.includes(left) ? [...kept, left] : kept;
  return entries.filter(({ route }) => route.name !== 'player');
}

/** Every screen under a chrome goes in the one scope that chrome is reachable
 *  from, and every other screen in a scope of its own. */
export function groupsOf(scene: Scene, chrome: readonly TvChrome[]): ScreenGroup[] {
  const groups = new Map<string, ScreenGroup>();
  for (const entry of drawnIn(scene)) {
    const layers = chrome.filter((layer) => layer.routes.includes(entry.route.name));
    const key = layers.length > 0 ? CHROME : entry.key;
    const held = groups.get(key);
    const drawn = { entry, as: drawnAs(entry, scene) };
    const screens = [...(held?.screens ?? []), drawn];
    groups.set(
      key,
      held?.shown
        ? { ...held, screens }
        : { key, shown: drawn.as === 'front', front: entry, screens, layers },
    );
  }
  return [...groups.values()];
}

interface KeptScreenProps extends DrawnScreen {
  /** Whether it is the one its scope shows. */
  front: boolean;
  Screen: ComponentType;
}

/** What a screen drawn `as` such does on the television. */
function useMotion(as: DrawnScreen['as']): ScreenMotion {
  const still = useSettledValue(as === 'front', MOVES_MS);
  if (!useFlag('newTv')) {
    return 'still';
  }
  if (as === 'left') {
    return 'out';
  }
  return as === 'front' && still ? 'still' : 'in';
}

function KeptScreen({ entry, as, front, Screen }: Readonly<KeptScreenProps>) {
  const page = useRef<NodeHandle>(null);
  const screen = useMemo(
    () => (
      <EntryNav entry={entry}>
        <PageCtx value={page}>
          <Screen />
        </PageCtx>
      </EntryNav>
    ),
    [entry, Screen],
  );
  const motion = useMotion(as);
  const kept = (
    <FocusScreen ref={page} shown={front || as !== 'kept'} motion={motion}>
      {screen}
    </FocusScreen>
  );
  return (
    <Feature flag="newTv" fallback={kept}>
      <ScreenGlide name={entry.key} as={as}>
        {kept}
      </ScreenGlide>
    </Feature>
  );
}

function Chrome({ front, layers }: Readonly<Pick<ScreenGroup, 'front' | 'layers'>>) {
  return (
    <EntryNav entry={front}>
      {layers.map((layer) => (
        <layer.render key={layer.routes[0]} />
      ))}
    </EntryNav>
  );
}

/** One focus scope and the screens kept in it. Only the front one shows, and
 *  none while another scope or the player has the television. */
export function ScreenScope({
  group: { front, shown, screens: drawn, layers },
  screens,
}: Readonly<{ group: ScreenGroup; screens: TvScreens }>) {
  const live = shown || drawn.some(({ as }) => as !== 'kept');
  // The focus engine on Apple TV / Android TV invents no entry point on its own;
  // without <FocusScope> a screen with no `autoFocus` control mounts with focus
  // nowhere and the remote does nothing.
  return (
    <Activity mode={live ? 'visible' : 'hidden'}>
      <FocusScope>
        <ConfirmHost>
          <Chrome front={front} layers={layers} />
          {drawn.map(({ entry, as }) => (
            <KeptScreen
              key={entry.key}
              entry={entry}
              as={as}
              front={entry === front}
              Screen={screens[entry.route.name]}
            />
          ))}
          {/* Inside the scope, because that is what a dialog needs to take the
            remote: outside one, `useLockFocusBehind` is a documented no-op and
            the panel's own buttons never register with a navigator. */}
          {shown ? <HomeConsentPrompt /> : null}
          {shown ? <UrgentNoticePrompt /> : null}
        </ConfirmHost>
      </FocusScope>
    </Activity>
  );
}
