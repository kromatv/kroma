import { File, type FileHandle, FileMode } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';
import { readWhole, writeWhole } from '#mobile/lib/offline/whole-file';
import { DIR, nameOf } from '../paths';
import { type TransferMeta, transferMetaFrom } from '../transfer-order';
import { type Cut, laneBytes } from './cut';

const READ = 4 * 1024 * 1024;
const PLAN = '.plan';

/** A transfer whose file comes in lanes. */
export type CutMeta = TransferMeta & { cut: Cut };

/** Whether several connections carry a transfer. */
export const isCut = (meta: TransferMeta | null): meta is CutMeta => Boolean(meta?.cut);

/** Where each lane of a download is written. */
export const laneFiles = ({ fileUri, cut }: CutMeta): string[] =>
  Array.from({ length: cut.lanes }, (_, lane) => `${fileUri}.lane${lane}`);

/** What a download in lanes holds on the phone until it is one file. */
export const filesInLanes = (meta: CutMeta): string[] => [
  meta.fileUri,
  `${meta.fileUri}${PLAN}`,
  ...laneFiles(meta),
];

/** Keeps how a download is cut, so a launch that finds its lanes can put them
 * together. */
export const keepPlan = (meta: CutMeta): Promise<void> =>
  writeWhole(DIR, `${nameOf(meta.fileUri)}${PLAN}`, JSON.stringify(meta));

async function planAt(name: string): Promise<CutMeta | null> {
  try {
    const meta = transferMetaFrom(JSON.parse((await readWhole(DIR, name)) ?? 'null'));
    return isCut(meta) ? meta : null;
  } catch {
    return null;
  }
}

/** The downloads in lanes that an earlier launch began and did not finish. */
export async function plansLeft(): Promise<CutMeta[]> {
  const names = await FileSystem.readDirectoryAsync(DIR).catch((): string[] => []);
  const plans = await Promise.all(names.filter((name) => name.endsWith(PLAN)).map(planAt));
  return plans.filter((plan) => plan !== null);
}

/** Deletes the lanes of a download and its plan. */
export async function dropLanes(meta: CutMeta): Promise<void> {
  const files = filesInLanes(meta).slice(1);
  await Promise.all(
    files.map((uri) => FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined)),
  );
}

async function copy(from: FileHandle, to: FileHandle, length: number): Promise<void> {
  const bytes = await from.readBytes(Math.min(READ, length));
  if (bytes.length === 0) {
    return;
  }
  await to.writeBytes(bytes);
  if (bytes.length < length) {
    await copy(from, to, length - bytes.length);
  }
}

async function takeTurns(lanes: FileHandle[], whole: FileHandle, cut: Cut): Promise<void> {
  const sizes = lanes.map(({ size }) => Number(size));
  const total = sizes.reduce((sum, size) => sum + size, 0);
  if (sizes.some((size, lane) => size !== laneBytes(cut, lane, total))) {
    throw new Error(`the lanes are not of one file: ${sizes.join(', ')}`);
  }
  const turns = Array.from({ length: Math.ceil(Math.max(...sizes) / cut.stripe) }, () => lanes);
  await turns
    .flat()
    .reduce((before, lane) => before.then(() => copy(lane, whole, cut.stripe)), Promise.resolve());
}

/** Puts the lanes of a download together into its file, then deletes them.
 * Rejects when they are not the lanes of one file. */
export async function joinLanes(meta: CutMeta): Promise<void> {
  const file = new File(meta.fileUri);
  file.create({ overwrite: true });
  const open: FileHandle[] = [];
  const opened = (uri: string, mode: FileMode) => {
    const handle = new File(uri).open(mode);
    open.push(handle);
    return handle;
  };
  try {
    const whole = opened(meta.fileUri, FileMode.WriteOnly);
    const lanes = laneFiles(meta).map((uri) => opened(uri, FileMode.ReadOnly));
    await takeTurns(lanes, whole, meta.cut);
  } finally {
    for (const handle of open) {
      handle.close();
    }
  }
  await dropLanes(meta);
}
