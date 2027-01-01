import type { AscEditor } from '../testflight/asc-client';
import { oneByOne } from '../one-by-one';
import { storeNotes } from '../release/store-notes';
import { root } from '../root';
import { FOLDERS, type Page, putPages, putSubtitles, readPages } from './pages';
import {
  attachBuild,
  processedBuild,
  type ReleasedBuild,
  sendForReview,
  sentBuild,
} from './review';
import { isEditable, prepareVersion, type StorePage, type StoreVersion } from './versions';

const WAIT_MS = 45 * 60_000;
const SCREENS = { ios: 'phone', tvos: 'tv' } as const;

interface Prepared {
  page: StorePage;
  version: StoreVersion;
  pages: Page[];
}

async function prepare(asc: AscEditor, page: StorePage, release: ReleasedBuild): Promise<Prepared> {
  const { version, update } = await prepareVersion(asc, page, release.version);
  const news = update ? storeNotes(root, release.version, SCREENS[page.platform]) : [];
  return { page, version, pages: readPages(page.platform, news) };
}

const row = (page: StorePage, { version, build }: ReleasedBuild, outcome: string) =>
  `| ${page.platform} | ${version} (${build}) | ${outcome} |`;

async function fill(
  asc: AscEditor,
  { page, version, pages }: Prepared,
  release: ReleasedBuild,
): Promise<ReleasedBuild> {
  const wanted = await sentBuild(asc, page, release);
  const build = await processedBuild(asc, page, { wanted, deadline: Date.now() + WAIT_MS });
  await putPages(asc, version.id, pages);
  await attachBuild(asc, version.id, build);
  return wanted;
}

async function submitOne(
  asc: AscEditor,
  prepared: Prepared,
  release: ReleasedBuild,
): Promise<string> {
  const { page, version } = prepared;
  const editable = isEditable(version.state);
  if (!editable && version.state !== 'READY_FOR_REVIEW') {
    return row(page, release, `already there, ${version.state}`);
  }
  const sent = editable ? await fill(asc, prepared, release) : release;
  await sendForReview(asc, page, version.id);
  return row(page, sent, 'sent to App Review');
}

/**
 * Sends `release` to App Review on every platform, its page and its "what's
 * new" with it. One platform Apple refuses does not hold the other back, and
 * `refused` says why.
 */
export async function submitRelease(
  asc: AscEditor,
  app: string,
  release: ReleasedBuild,
): Promise<{ rows: string[]; refused: string[] }> {
  const prepared = await oneByOne(FOLDERS, (platform) => prepare(asc, { app, platform }, release));
  await putSubtitles(asc, app);
  const outcomes = await Promise.allSettled(prepared.map((p) => submitOne(asc, p, release)));
  return {
    rows: outcomes.flatMap((o) => (o.status === 'fulfilled' ? [o.value] : [])),
    refused: outcomes.flatMap((o) => (o.status === 'rejected' ? [String(o.reason)] : [])),
  };
}
