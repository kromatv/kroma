export interface Line {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const user = (id: string, text: string): Line => ({ id, role: 'user', text });

const assistant = (id: string, text: string): Line => ({ id, role: 'assistant', text });

export const STREAMING: readonly Line[] = [
  user(
    'u1',
    "I'm building a chat for our app and the scroll behavior is driving me nuts. Every time the AI streams a reply, the whole thread jumps around.",
  ),
  assistant(
    'a1',
    "That's the classic streaming scroll problem. Wrap your message list in MessageScroller and turn on autoScroll. The view stays on the newest line as words arrive, so readers see the latest text land in place.\n\nThe important part: it only follows while the reader is already at the bottom. The moment they scroll up to read something earlier, it backs off and their position is kept. You get smooth streaming without fighting the reader.",
  ),
  user(
    'u2',
    'Okay, but when someone sends a new message the view still feels jarring, like the whole conversation reloads from the top.',
  ),
  assistant(
    'a2',
    'Give every row a MessageScroller.Item with a stable id. The scroller can then tell a new turn at the end from older rows loaded above it, so the rows already on screen stay where they were.\n\nNothing reloads. The new turn lands under the last one, and the reply grows into the room below it.',
  ),
  user(
    'u3',
    "And if they've scrolled up to re-read an older answer? I don't want to yank them back down.",
  ),
  assistant(
    'a3',
    "You won't. It only follows while the view is already at the bottom, so scrolling up is a deliberate opt-out. Their place in the thread stays put even as new words keep arriving below.\n\nWhen there is content they haven't seen yet, MessageScroller.Jump appears at the bottom of the view. One press takes them back to the newest message and starts following again. Quiet when you're caught up, helpful when you're not.",
  ),
  user('u4', 'Last one. Does this work with assistive tech?'),
  assistant(
    'a4',
    'The transcript is a log, so screen readers announce new messages as they stream in, and it is marked busy while a reply is still arriving.\n\nThe jump button is a real button with a name, drawn only while the reader is behind, so there is no ghost focus stop. Under a remote, the transcript scrolls with the focus.',
  ),
];

export const INCIDENT: readonly Line[] = [
  user('i1', 'Can you summarize the incident channel?'),
  assistant(
    'i2',
    'The first alert was a delayed export job. It started backing up around 09:42 UTC and triggered the warning once the retry queue crossed the threshold.\n\nNo customer-facing checkout paths were affected, but exports for larger workspaces were running about 12 minutes behind.',
  ),
  user('i3', 'Was checkout affected?'),
  assistant(
    'i4',
    'No checkout errors were reported. Payment authorization, order creation, and confirmation emails stayed inside their normal latency bands.\n\nThe only elevated metric was export queue depth, which maps to analytics downloads instead of checkout.',
  ),
  user('i5', 'What changed in the last deploy?'),
  assistant(
    'i6',
    'Only the export queue worker changed. The deploy moved large CSV jobs onto the shared retry policy, which made each failed attempt hold a worker slot longer than before.\n\nThe app deploy did not include checkout, pricing, or billing API changes.',
  ),
  user('i7', 'Do we need to roll back?'),
  assistant(
    'i8',
    'Not yet. Queue depth is recovering after we reduced retry concurrency, and the oldest pending job is now under five minutes old.\n\nKeep rollback ready if the queue starts climbing again, but the current trend points toward recovery.',
  ),
  user('i9', 'Keep watching for customer-visible issues.'),
  assistant(
    'i10',
    'I will watch the queue and support tags for another 15 minutes. I am tracking export failures, delayed download requests, and any support thread that mentions missing reports.\n\nIf those stay quiet through the next batch window, we can close this as an internal degradation.',
  ),
];
