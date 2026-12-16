import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

interface Box {
  type: string;
  start: number;
  end: number;
}

const PORTRAIT = new URL('../../assets/kroma-intro-hevc-portrait.mp4', import.meta.url);

const LANDSCAPE = ['kroma-intro-hevc.mp4', 'kroma-intro-hevc-1080.mp4', 'kroma-intro-h264.mp4'];

const fromHere = createRequire(import.meta.url);

function children(file: Buffer, parent: Box): Box[] {
  const boxes: Box[] = [];
  for (let at = parent.start; at + 8 <= parent.end;) {
    const size = Math.max(file.readUInt32BE(at), 8);
    boxes.push({ type: file.toString('latin1', at + 4, at + 8), start: at + 8, end: at + size });
    at += size;
  }
  return boxes;
}

function child(file: Buffer, parent: Box, type: string): Box {
  const found = children(file, parent).find((box) => box.type === type);
  if (found === undefined) {
    throw new Error(`no ${type} box`);
  }
  return found;
}

function descend(file: Buffer, from: Box, path: readonly string[]): Box {
  return path.reduce((box, type) => child(file, box, type), from);
}

function words(file: Buffer, box: Box, skip: number): number[] {
  const values: number[] = [];
  for (let at = box.start + skip; at + 4 <= box.end; at += 4) {
    values.push(file.readUInt32BE(at));
  }
  return values;
}

function isSound(file: Buffer, box: Box): boolean {
  if (box.type !== 'trak') {
    return false;
  }
  const { start } = descend(file, box, ['mdia', 'hdlr']);
  return file.toString('latin1', start + 8, start + 12) === 'soun';
}

function soundTrack(file: Buffer): Box {
  const moov = child(file, { type: 'file', start: 0, end: file.length }, 'moov');
  const track = children(file, moov).find((box) => isSound(file, box));
  if (track === undefined) {
    throw new Error('no sound track');
  }
  return track;
}

function sampleSizes(file: Buffer, table: Box): number[] {
  const [fixed = 0, count = 0, ...sizes] = words(file, child(file, table, 'stsz'), 4);
  return fixed === 0 ? sizes : Array.from({ length: count }, () => fixed);
}

function samplesPerChunk(file: Buffer, table: Box, chunks: number): number[] {
  const runs = words(file, child(file, table, 'stsc'), 8);
  const counts = Array.from({ length: chunks }, () => 0);
  for (let run = 0; run + 2 < runs.length; run += 3) {
    counts.fill(runs[run + 1] ?? 0, (runs[run] ?? 1) - 1);
  }
  return counts;
}

function samples(file: Buffer, table: Box): Buffer[] {
  const sizes = sampleSizes(file, table);
  const offsets = words(file, child(file, table, 'stco'), 8);
  const counts = samplesPerChunk(file, table, offsets.length);
  const found: Buffer[] = [];
  offsets.forEach((offset, chunk) => {
    let at = offset;
    for (let n = 0; n < (counts[chunk] ?? 0); n += 1) {
      const size = sizes[found.length] ?? 0;
      found.push(file.subarray(at, at + size));
      at += size;
    }
  });
  return found;
}

function soundOf(path: string | URL): { frames: number; digest: string } {
  const file = readFileSync(path);
  const track = soundTrack(file);
  const edits = descend(file, track, ['edts', 'elst']);
  const frames = samples(file, descend(file, track, ['mdia', 'minf', 'stbl']));
  const hash = createHash('sha256').update(file.subarray(edits.start, edits.end));
  for (const frame of frames) {
    hash.update(frame);
  }
  return { frames: frames.length, digest: hash.digest('hex') };
}

describe('the portrait intro film', () => {
  it.each(LANDSCAPE)('plays the sound of %s, frame for frame and from the same instant', (name) => {
    const landscape = fromHere.resolve(`@kromatv/ui/src/assets/${name}`);

    expect(soundOf(PORTRAIT)).toEqual(soundOf(landscape));
  });
});
