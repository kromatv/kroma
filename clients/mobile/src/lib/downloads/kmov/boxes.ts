import type { FileHandle } from 'expo-file-system';
import { z } from 'zod';

const WORD = 4;
const TYPE = 'uuid';
const KROMA_ID = [
  0x10, 0x29, 0xf5, 0xe2, 0x15, 0xd1, 0x4d, 0x3d, 0x87, 0x8d, 0x67, 0xfe, 0x94, 0xa3, 0xbc, 0x1a,
];
const LABEL_SIZE_AT = 2 * WORD + KROMA_ID.length;
const FIXED = LABEL_SIZE_AT + WORD;

const Label = z.object({ part: z.string() });

/** What a part of a `.kmov` says of itself: its name, and what its reader needs
 *  to know of its bytes. */
export type Label = z.infer<typeof Label> & Record<string, unknown>;

/** The names of the parts a `.kmov` holds after its film, and where the last
 *  whole one ends. */
export interface Parts {
  names: string[];
  end: number;
}

const TYPE_AND_ID = [...new TextEncoder().encode(TYPE), ...KROMA_ID];

const wordAt = (bytes: Uint8Array, offset: number) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset);

const isOurs = (head: Uint8Array) =>
  head.subarray(WORD, LABEL_SIZE_AT).every((byte, at) => byte === TYPE_AND_ID[at]);

/** One part as the MP4 box it is kept in: any reader of MP4 steps over a `uuid`
 *  box whose id it does not know. */
export function partBox(label: Label, data: Uint8Array): Uint8Array {
  const said = new TextEncoder().encode(JSON.stringify(label));
  const box = new Uint8Array(FIXED + said.length + data.length);
  const words = new DataView(box.buffer);
  words.setUint32(0, box.length);
  box.set(TYPE_AND_ID, WORD);
  words.setUint32(LABEL_SIZE_AT, said.length);
  box.set(said, FIXED);
  box.set(data, FIXED + said.length);
  return box;
}

const isShorter = ({ size }: FileHandle, than: number) => size === null || size < than;

function readAt(handle: FileHandle, offset: number, length: number): Promise<Uint8Array> {
  handle.offset = offset;
  return handle.readBytes(length);
}

async function wholePartAt(handle: FileHandle, start: number, head: Uint8Array) {
  if (head.length < FIXED) {
    return null;
  }
  const size = wordAt(head, 0);
  if (size <= FIXED || isShorter(handle, start + size)) {
    return null;
  }
  const said = await readAt(handle, start + FIXED, wordAt(head, LABEL_SIZE_AT));
  return { end: start + size, ...Label.parse(JSON.parse(new TextDecoder().decode(said))) };
}

/** The parts after the first `filmSize` bytes of `handle`, which are the film.
 *  One cut short, which an app stopped while it wrote leaves, is not among them.
 *  Null when what comes after those bytes is no part: they are not the whole
 *  film, and nothing may be written there. */
export async function readParts(handle: FileHandle, filmSize: number): Promise<Parts | null> {
  const names: string[] = [];
  const from = async (start: number): Promise<Parts | null> => {
    const head = await readAt(handle, start, FIXED);
    if (!isOurs(head)) {
      return null;
    }
    const part = await wholePartAt(handle, start, head);
    if (!part) {
      return { names, end: start };
    }
    names.push(part.part);
    return from(part.end);
  };
  return isShorter(handle, filmSize) ? null : from(filmSize);
}
