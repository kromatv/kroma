import { type FocusHandle, useFocusNav } from '@kromatv/ui/kit';
import { useRef, useState } from 'react';
import { useNav } from '#tv/shared/navigation/router';
import { type SettingsPane, paneId } from './panes';

/** What the left pane's rows report, by the id of their pane. */
export interface PaneRowEvents {
  register: (id: string, handle: FocusHandle | null) => void;
  onFocus: (id: string) => void;
  onBlur: () => void;
  onEnter: () => void;
}

const idOf = (pane: SettingsPane | undefined) => (pane ? paneId(pane) : '');

/** Which pane the left column is on, and whether the focus is in it. */
function useLeftPane(panes: readonly SettingsPane[]) {
  const [activeId, setActiveId] = useState(() => idOf(panes[0]));
  const rows = useRef(new Map<string, FocusHandle>());
  const detail = useRef<FocusHandle>(null);
  const onLeft = useRef(true);
  const events: PaneRowEvents = {
    register: (id, handle) => {
      if (handle) {
        rows.current.set(id, handle);
      } else {
        rows.current.delete(id);
      }
    },
    onFocus: (id) => {
      onLeft.current = true;
      setActiveId(id);
    },
    onBlur: () => {
      onLeft.current = false;
    },
    onEnter: () => detail.current?.focus(),
  };
  const active = panes.find((pane) => paneId(pane) === activeId) ?? panes[0];
  return { active, rows, detail, onLeft, events };
}

/** The focus of the settings screen's two panes. Back goes from an open picker
 * to its row, from the right pane to the left one, and from there off the screen.
 * `visit` counts the times the right pane was left with Back. */
export function usePaneFocus(panes: readonly SettingsPane[]) {
  const nav = useNav();
  const { active, rows, detail, onLeft, events } = useLeftPane(panes);
  const popups = useRef(0);
  const [visit, setVisit] = useState(0);

  useFocusNav({
    onBack: () => {
      if (popups.current > 0) {
        return false;
      }
      if (onLeft.current || !active) {
        nav.back();
        return undefined;
      }
      setVisit((n) => n + 1);
      rows.current.get(paneId(active))?.focus();
      return undefined;
    },
  });

  const countPopup = (delta: 1 | -1) => {
    popups.current += delta;
  };

  return { active, detail, visit, events, countPopup };
}
