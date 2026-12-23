import { engine } from '../engine/engine';
import { type Live, setLive } from '../live';
import type { DevtoolsSession } from '../session';
import { CHORD_CODES } from './chord-codes';
import { Panel } from './panel.component';
import { letterOf } from './shortcut';

export interface LivePanelProps {
  live: Live;
  editor: string | null;
  onSession: (fields: Partial<DevtoolsSession>) => void;
}

/** The panel, set to what the tools are doing to the page. */
export function LivePanel({ live, editor, onSession }: Readonly<LivePanelProps>) {
  const { keys, outline, locale } = live;
  return (
    <Panel
      locale={locale ?? engine().activeLocale()}
      keys={keys}
      outline={outline}
      editor={editor}
      onLocale={(next) => setLive({ locale: next === engine().activeLocale() ? null : next })}
      onKeys={(next) => setLive({ keys: next })}
      onOutline={(next) => setLive({ outline: next })}
      onEditor={(next) => onSession({ editor: next })}
      onClose={() => onSession({ open: false })}
      canReset={keys || outline !== 'off' || locale !== null}
      onReset={() => setLive({ keys: false, outline: 'off', locale: null })}
      keysKey={letterOf(CHORD_CODES.keys)}
      outlineKey={letterOf(CHORD_CODES.outline)}
      panelKey={letterOf(CHORD_CODES.panel)}
    />
  );
}
