import { IconButton } from '@kromatv/ui/kit';
import { useState, useSyncExternalStore } from 'react';
import { useRenderedLocale } from '../engine/rendered-locale';
import { type Live, liveState, type Outline, onLiveChange, setLive } from '../live';
import { confirmTarget, editTarget, type MessageTarget } from '../overlay/message-target';
import { probed } from '../overlay/probe';
import { ProbeCard } from '../overlay/probe-card.component';
import { useOverlay } from '../overlay/use-overlay.hook';
import { openInLingua, useLingua } from '../server/lingua';
import { confirmMessage } from '../server/status';
import { useStatus } from '../server/use-status.hook';
import type { DevtoolsSession } from '../session';
import { CHORD_CODES } from './chord-codes';
import { LivePanel } from './live-panel.component';
import { MessageEditor } from './message-editor.component';
import { letterOf } from './shortcut';
import { useParked } from './use-parked.hook';
import { useSession } from './use-session.hook';
import { useShortcut } from './use-shortcut.hook';

const NEXT_OUTLINE: Record<Outline, Outline> = { off: 'problems', problems: 'all', all: 'off' };

export function Devtools({ host }: Readonly<{ host: HTMLElement }>) {
  const [session, patch] = useSession();
  const { open, editor } = session;
  const live = useSyncExternalStore(onLiveChange, liveState, liveState);
  const [editing, setEditing] = useState<MessageTarget | null>(null);
  const rendered = useRenderedLocale();
  const inspecting = live.outline !== 'off';
  const lingua = useLingua(open || inspecting);
  useParked(host, session);
  useOverlay(live.outline, editor);
  useStatus(open || inspecting ? rendered : null);

  const pointedAt = () => editTarget(probed()) ?? editing;
  const close = () => setEditing(null);
  useShortcut(
    [
      { code: CHORD_CODES.keys, run: () => setLive({ keys: !live.keys }) },
      { code: CHORD_CODES.outline, run: () => setLive({ outline: NEXT_OUTLINE[live.outline] }) },
      { code: CHORD_CODES.panel, run: () => patch({ open: !open }) },
      { code: CHORD_CODES.edit, run: () => setEditing(pointedAt()) },
      { code: CHORD_CODES.confirm, run: confirmPointedAt },
      { code: CHORD_CODES.lingua, run: () => openInLingua(lingua, pointedAt()) },
    ],
    () => {
      if (editing) {
        close();
      } else if (open) {
        patch({ open: false });
      }
    },
  );

  return (
    <>
      {editing ? (
        <MessageEditor
          key={`${editing.scope}@${editing.locale}/${editing.key}`}
          target={editing}
          lingua={lingua}
          onClose={close}
          onSaved={close}
        />
      ) : (
        <Arranged live={live} session={session} onSession={patch} />
      )}
      <ProbeCard
        editKey={letterOf(CHORD_CODES.edit)}
        confirmKey={letterOf(CHORD_CODES.confirm)}
        linguaKey={letterOf(CHORD_CODES.lingua)}
        lingua={lingua}
      />
    </>
  );
}

interface ArrangedProps {
  live: Live;
  session: DevtoolsSession;
  onSession: (fields: Partial<DevtoolsSession>) => void;
}

function Arranged({ live, session, onSession }: Readonly<ArrangedProps>) {
  if (session.open) {
    return <LivePanel live={live} editor={session.editor} onSession={onSession} />;
  }
  const inspecting = live.keys || live.outline !== 'off';
  return <Bubble on={inspecting} onPress={() => onSession({ open: true })} />;
}

function confirmPointedAt(): void {
  const target = confirmTarget(probed());
  if (target) {
    void confirmMessage(target);
  }
}

function Bubble({ on, onPress }: Readonly<{ on: boolean; onPress: () => void }>) {
  return (
    <IconButton
      icon="language"
      label="i18n devtools"
      variant="glass"
      active={on}
      onPress={onPress}
    />
  );
}
