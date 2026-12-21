// @vitest-environment jsdom

import type { RoomMessage } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { drawn, watcher } from '#app/features/together/room/room-chrome.fixture';
import { RoomTimelineRow } from '#app/features/together/room/room-timeline-row.component';

const ANA = watcher('u-ana', 'Ana');

function run({ mine, texts }: Readonly<{ mine: boolean; texts: readonly string[] }>) {
  const messages = texts.map((text, at): RoomMessage => ({
    kind: 'message',
    id: at + 1,
    by: ANA,
    atMs: 0,
    text,
  }));
  drawn(<RoomTimelineRow row={{ kind: 'run', id: 'm1', by: ANA, mine, messages }} />);
}

describe('a run of messages in the room panel', () => {
  it('names someone else above the first and shows their face by the last', () => {
    run({ mine: false, texts: ['First', 'Second', 'Third'] });

    expect(document.body.textContent).toBe('AnaFirstSecondANThird');
  });

  it('draws what the viewer wrote with neither their name nor their face', () => {
    run({ mine: true, texts: ['First', 'Second'] });

    expect(document.body.textContent).toBe('FirstSecond');
  });
});
