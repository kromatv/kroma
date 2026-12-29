import { listen } from '#web/shared/lib/device/listen';

const HOLDS = 'video, audio, [role="dialog"], [role="alertdialog"]';

const isAskedToStay = () =>
  !globalThis.dispatchEvent(new Event('beforeunload', { cancelable: true }));

/** Follows what the person does on the page, and answers whether loading it again
 *  now would lose anything: something that plays, a dialog, a field written in
 *  since the page opened, changes not saved. */
export function watchPageAtRest(): () => boolean {
  const written = { on: '' };
  listen(document, 'input', () => {
    written.on = location.href;
  });
  return () => written.on !== location.href && !document.querySelector(HOLDS) && !isAskedToStay();
}
