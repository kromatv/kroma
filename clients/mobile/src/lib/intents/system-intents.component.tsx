import { useSystemIntents } from './use-system-intents.hook';
import { useTitleCatalog } from './use-title-catalog.hook';

/** The signed-in app's side of Siri, Shortcuts and Spotlight: the titles they
 *  can name, and the answer to what they ask. Draws nothing. */
export function SystemIntents() {
  useTitleCatalog();
  useSystemIntents();
  return null;
}
