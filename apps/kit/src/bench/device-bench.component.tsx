import type { StoryEntry } from '@kromatv/workbench';
import { useState } from 'react';
import { KitBench } from './bench.component';
import type { BenchLink } from './link';
import type { BenchReport } from './report';
import { scenesOf } from './scenes';

/** A native view has its box by the time its effects run. */
const alreadyLaidOut = () => undefined;

const isStory = <T,>(story: T | undefined): story is T => story !== undefined;

/** The bench inside the installed app, which sends its report to the computer
 *  that opened it. */
export function DeviceBench({
  link,
  stories,
}: Readonly<{ link: BenchLink; stories: readonly StoryEntry[] }>) {
  const [scenes] = useState(() =>
    scenesOf(stories.map((entry) => entry.ready()).filter(isStory), link.only),
  );
  const [send] = useState(() => async (report: BenchReport) => {
    await fetch(link.to, { method: 'POST', body: JSON.stringify(report) });
  });
  return <KitBench scenes={scenes} layOut={alreadyLaidOut} onReport={send} />;
}
