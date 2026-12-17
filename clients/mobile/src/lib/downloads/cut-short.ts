import { File, FileMode } from 'expo-file-system';

const BOX_HEAD = 8;
const MFRO_SIZE = 16;

const typeOf = (bytes: Uint8Array) => String.fromCodePoint(...bytes.subarray(4, BOX_HEAD));

const sizeOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);

function indexSize(tail: Uint8Array, fileSize: number): number | null {
  if (tail.length !== MFRO_SIZE || sizeOf(tail) !== MFRO_SIZE || typeOf(tail) !== 'mfro') {
    return null;
  }
  const size = sizeOf(tail.subarray(12));
  return size >= BOX_HEAD + MFRO_SIZE && size <= fileSize ? size : null;
}

async function readAt(file: File, offset: number, length: number): Promise<Uint8Array> {
  const handle = file.open(FileMode.ReadOnly);
  try {
    handle.offset = offset;
    return await handle.readBytes(length);
  } finally {
    handle.close();
  }
}

async function endsOnIndex(file: File, size: number): Promise<boolean> {
  const index = indexSize(await readAt(file, size - MFRO_SIZE, MFRO_SIZE), size);
  if (index === null) {
    return false;
  }
  const head = await readAt(file, size - index, BOX_HEAD);
  return head.length === BOX_HEAD && sizeOf(head) === index && typeOf(head) === 'mfra';
}

/** Whether the fragmented MP4 the server remuxed into `uri`, `size` bytes
 *  long, stopped before its end: its muxer writes the fragment index (`mfra`)
 *  last, once every fragment is out, so a remux cut short ends without one and
 *  with no length that could have told the transfer it was short. A file this
 *  cannot read is not called cut short. */
export async function isCutShort(uri: string, size: number): Promise<boolean> {
  if (size < BOX_HEAD + MFRO_SIZE) {
    return true;
  }
  try {
    return !(await endsOnIndex(new File(uri), size));
  } catch {
    return false;
  }
}
