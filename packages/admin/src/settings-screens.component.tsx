import type { MessageKey } from '@kromatv/i18n';
import { SettingsView } from '@kromatv/module-sdk';
import type { ReactElement } from 'react';

function settingsScreen(
  view: string,
  titleKey: MessageKey,
  subtitleKey: MessageKey,
): () => ReactElement {
  return function SettingsScreen() {
    return <SettingsView view={view} titleKey={titleKey} subtitleKey={subtitleKey} />;
  };
}

/** The server's general settings: its identity, preferences and appearance,
 *  as the server describes them. */
export const GeneralSettingsScreen = settingsScreen(
  'general',
  'admin.pageGeneral',
  'admin.pageGeneralSub',
);

/** How the server transcodes: hardware acceleration and conversion quality. */
export const TranscoderSettingsScreen = settingsScreen(
  'transcoder',
  'admin.pageTranscoder',
  'admin.pageTranscoderSub',
);
