const asBytes = (text: string) => Uint8Array.from(text, (char) => char.codePointAt(0) ?? 0);

const ID = '1029f5e215d14d3d878d67fe94a3bc1a';

const hex = (text: string) =>
  Array.from(asBytes(text), (byte) => byte.toString(16).padStart(2, '0')).join('');

/** The type and the id of a box of ours, a character for each byte. */
export const KROMA_BOX = `uuid${(ID.match(/../g) ?? []).map((byte) => String.fromCodePoint(Number.parseInt(byte, 16))).join('')}`;

export interface HeldPart {
  label: { part: string };
  data: string;
}

/** The parts of a `.kmov`, a character for each byte, read as an MP4 reader that
 *  knows KROMA's boxes would. */
export function readKmov(text: string, filmSize: number): HeldPart[] {
  if (filmSize === text.length) {
    return [];
  }
  const words = new DataView(asBytes(text).buffer);
  const size = words.getUint32(filmSize);
  const box = text.slice(filmSize, filmSize + size);
  if (size > box.length || box.slice(4, 8) !== 'uuid' || hex(box.slice(8, 24)) !== ID) {
    throw new Error(`no part of ours at ${filmSize}`);
  }
  const labelEnd = 28 + words.getUint32(filmSize + 24);
  const said = new TextDecoder().decode(asBytes(box.slice(28, labelEnd)));
  return [
    { label: JSON.parse(said), data: box.slice(labelEnd) },
    ...readKmov(text, filmSize + size),
  ];
}
