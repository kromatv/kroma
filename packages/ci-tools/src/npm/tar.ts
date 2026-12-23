import { gunzipSync } from 'node:zlib';
import type { PackageFiles } from './content-hash';

const BLOCK = 512;

function text(block: Uint8Array, start: number, length: number): string {
  const raw = block.subarray(start, start + length);
  const end = raw.indexOf(0);
  return new TextDecoder().decode(end === -1 ? raw : raw.subarray(0, end));
}

function paxPath(body: Uint8Array): string | undefined {
  const line = new TextDecoder()
    .decode(body)
    .split('\n')
    .find((entry) => entry.includes(' path='));
  return line?.slice(line.indexOf(' path=') + ' path='.length);
}

interface Entry {
  type: string;
  name: string;
  body: Uint8Array;
}

function typeOf(header: Uint8Array): string {
  const byte = header[156];
  return byte ? String.fromCodePoint(byte) : '0';
}

function ustarName(header: Uint8Array): string {
  const prefix = text(header, 345, 155);
  const name = text(header, 0, 100);
  return prefix ? `${prefix}/${name}` : name;
}

function* entriesOf(tar: Uint8Array): Generator<Entry> {
  let offset = 0;
  while (offset + BLOCK <= tar.length) {
    const header = tar.subarray(offset, offset + BLOCK);
    if (header.every((byte) => byte === 0)) {
      return;
    }
    const start = offset + BLOCK;
    const size = Number.parseInt(text(header, 124, 12).trim() || '0', 8);
    yield {
      type: typeOf(header),
      name: ustarName(header),
      body: tar.subarray(start, start + size),
    };
    offset = start + Math.ceil(size / BLOCK) * BLOCK;
  }
}

/** The regular files of an npm tarball, keyed by path with the leading
 *  `package/` directory removed. */
export function readTarball(gzipped: Uint8Array): PackageFiles {
  const files = new Map<string, Uint8Array>();
  let longName: string | undefined;
  for (const { type, name, body } of entriesOf(gunzipSync(gzipped))) {
    if (type === 'x') {
      longName = paxPath(body);
    } else if (type === 'L') {
      longName = text(body, 0, body.length);
    } else if (type === '0') {
      files.set((longName ?? name).split('/').slice(1).join('/'), body.slice());
      longName = undefined;
    }
  }
  return files;
}
