import { useContinueWidget } from './continue-widget.hook';

/** Keeps the Home Screen widgets on what the signed-in profile sees. Draws nothing. */
export function WidgetsPublisher(): null {
  useContinueWidget();
  return null;
}
