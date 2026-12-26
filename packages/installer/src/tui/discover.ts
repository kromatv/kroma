import * as p from '@clack/prompts';
import { watch } from '../discovery/scan';
import { diagnoseEmptyScan } from '../discovery/hints';
import { askForLocalNetwork, openPrivacySettings } from '../discovery/local-network';
import { messageOf } from '../shared/message-of';
import type { Television } from '../shared/television';
import { liveMultiselect } from './live-multiselect';
import { firstStatus, ScanReport } from './scan-report';

const MAX_ROUNDS = 40;

/**
 * The sets ticked, out of those of the platforms given, or of every platform
 * when none is. Null when the user cancelled.
 */
export async function discover(
  hosts?: readonly string[],
  platforms?: readonly string[],
): Promise<Television[] | null> {
  await askForLocalNetwork();

  const picker = liveMultiselect<string>({
    message: 'Which TVs get KROMA?',
    status: firstStatus(platforms),
  });
  const report = new ScanReport(picker, platforms);
  const controller = new AbortController();

  const scanning = watch({
    hosts,
    platforms,
    signal: controller.signal,
    onRound: (round) => {
      if (round > MAX_ROUNDS) {
        controller.abort();
        report.stop();
        return;
      }
      report.startRound(round);
    },
    onProgress: (done, total) => report.progress(done, total),
    onFound: (tv) => report.add(tv),
  }).catch((error: unknown) => {
    picker.notice(`the scan stopped: ${messageOf(error)}`);
    report.stop();
    return [];
  });

  const ticked = await picker.answer;
  controller.abort();
  await scanning;

  if (ticked === null) {
    return null;
  }
  if (report.found.size === 0) {
    await explain(platforms);
  }
  return ticked.flatMap((host) => {
    const tv = report.found.get(host);
    return tv ? [tv] : [];
  });
}

async function explain(platforms?: readonly string[]): Promise<void> {
  const { blocked, hints } = await diagnoseEmptyScan(platforms);
  p.note(hints.join('\n'), 'why nothing answered');
  if (!blocked) {
    return;
  }

  const open = await p.confirm({ message: 'Open System Settings there?', initialValue: true });
  if (p.isCancel(open) || !open) {
    return;
  }
  p.log.info((await openPrivacySettings()) ? 'System Settings is open' : 'could not open Settings');
}
