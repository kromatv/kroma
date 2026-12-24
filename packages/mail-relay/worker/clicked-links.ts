import { openBlock, openPending } from './activation';
import { optOutDone, optOutQuestion } from './block-page';
import { type Call, marksOf, nowSecs } from './env';
import { refusal, refuse } from './refusal';

const DEAD_LINK = refusal(404, 'this link is no longer valid');

type Clicked = (c: Call, blob: string) => Promise<Response>;

/** The link in an activation message. The question itself is asked on the
 * server's own page, so the relay only sends the browser there with what it
 * needs: the token, the blob to post back, and the address the server called
 * from, for the page to show beside the host. */
export const askToConfirm: Clicked = async (c, blob) => {
  const pending = await openPending(c.env.GRANT_SECRET, blob, nowSecs());
  if (!pending) {
    return refuse(c, DEAD_LINK);
  }
  const target = new URL(`${pending.o}/verify-email`);
  target.searchParams.set('token', pending.t);
  target.searchParams.set('activate', blob);
  if (pending.i) {
    target.searchParams.set('ip', pending.i);
  }
  return c.redirect(target.toString(), 303);
};

/** The click: the server is active from here on, and the browser goes back to
 * it to finish the verification the mailbox came for. */
export const confirm: Clicked = async (c, blob) => {
  const pending = await openPending(c.env.GRANT_SECRET, blob, nowSecs());
  if (!pending) {
    return refuse(c, DEAD_LINK);
  }
  await marksOf(c.env).activate(pending.o, pending.a);
  const target = new URL(`${pending.o}/verify-email`);
  target.searchParams.set('token', pending.t);
  return c.redirect(target.toString(), 303);
};

/** The opt-out link every delivered message carries: a page with one button. */
export const askToBlock: Clicked = async (c, blob) => {
  const block = await openBlock(c.env.GRANT_SECRET, blob, nowSecs());
  return block ? c.html(optOutQuestion(new URL(block.o).host)) : refuse(c, DEAD_LINK);
};

/** The click that stops this server's mail to this mailbox. The mailbox that
 * activated the server takes the activation with it. */
export const block: Clicked = async (c, blob) => {
  const opened = await openBlock(c.env.GRANT_SECRET, blob, nowSecs());
  if (!opened) {
    return refuse(c, DEAD_LINK);
  }
  const marks = marksOf(c.env);
  await marks.block(opened.o, opened.a);
  await marks.deactivateBy(opened.o, opened.a);
  return c.html(optOutDone(new URL(opened.o).host));
};
