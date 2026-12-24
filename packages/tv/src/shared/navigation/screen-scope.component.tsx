import { ConfirmHost, FocusScope, FocusScreen } from '@kromatv/ui/kit';
import { Activity, type ComponentType, useMemo } from 'react';
import { HomeConsentPrompt } from '#tv/shared/home-reach/home-consent-prompt.component';
import { UrgentNoticePrompt } from '#tv/shared/notifications/urgent-notice-prompt.component';
import { EntryNav } from './entry-nav.component';
import type { StackEntry } from './nav-stack';
import type { TvChrome, TvScreens } from './router';

/** The mounted screens that share one focus scope, and the chrome over the one
 *  in front. */
export interface ScreenGroup {
  key: string;
  front: StackEntry;
  entries: readonly StackEntry[];
  layers: readonly TvChrome[];
}

const CHROME = 'chrome';

/** Every screen under a chrome goes in the one scope that chrome is reachable
 *  from, and every other screen in a scope of its own. */
export function groupsOf(
  entries: readonly StackEntry[],
  chrome: readonly TvChrome[],
): ScreenGroup[] {
  const groups = new Map<string, ScreenGroup>();
  for (const entry of entries) {
    const layers = chrome.filter((layer) => layer.routes.includes(entry.route.name));
    const key = layers.length > 0 ? CHROME : entry.key;
    const held = groups.get(key)?.entries ?? [];
    groups.set(key, { key, front: entry, entries: [...held, entry], layers });
  }
  return [...groups.values()];
}

function KeptScreen({
  entry,
  shown,
  Screen,
}: Readonly<{ entry: StackEntry; shown: boolean; Screen: ComponentType }>) {
  const screen = useMemo(
    () => (
      <EntryNav entry={entry}>
        <Screen />
      </EntryNav>
    ),
    [entry, Screen],
  );
  return <FocusScreen shown={shown}>{screen}</FocusScreen>;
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
  group: { front, entries, layers },
  shown,
  screens,
}: Readonly<{ group: ScreenGroup; shown: boolean; screens: TvScreens }>) {
  // The focus engine on Apple TV / Android TV invents no entry point on its own;
  // without <FocusScope> a screen with no `autoFocus` control mounts with focus
  // nowhere and the remote does nothing.
  return (
    <Activity mode={shown ? 'visible' : 'hidden'}>
      <FocusScope>
        <ConfirmHost>
          <Chrome front={front} layers={layers} />
          {entries.map((entry) => (
            <KeptScreen
              key={entry.key}
              entry={entry}
              shown={entry === front}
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
