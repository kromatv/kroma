import { Color } from 'three';

/** How many colours there are for one second of the reel. */
const PACE = 5;

/** The mean colour of the reel, one after the other, as six digits each. */
const COLORS =
  '4b494c4b494c4b494c47454a444348273b57283b57283c58283c58293c58293c58293c58293c58293c58293c582a3c59' +
  '2a3c59293c59293c59293c592a3c592a3d592a3d592a3d582a3d582a3d582b3d582b3d582c3d592c3d592c3d582c3d58' +
  '2c3d582c3d582d3d585f522e5f522f5f522f5e522e5f522f5f522f5e522e5e522e5e512e5f512f5f512f61513060522f' +
  '5f522f5e522f5e512e5e512e5e522e5b4b2e5b4b2e5b4b2e5a4b2e5a4c2d584c2d584c2d584d2d594c2eab3e75aa3d75' +
  'a73b72a63a70a73c70a93e71ab4072a83f70a54470a44671a64370a74571ac4f74a44f668e5455b66658dd6b61e96562' +
  'd76c61de6868c9696cdb755ddc7b6ee7806eee846be38a79f488778ba9bd8da8bc8ea7ba94a8ba4e5f78475870778295' +
  '8491a78393b08597b78597b78597b88597b78597b88597b88597b78597b88597b78597b78597b78497b78497b7577e7a' +
  '4e797549757140726c3d706933615a305852294a43243f3727403a24403821403614382e1c4a3d1643390d332b133028';

const DIGITS = 6;
const LAST = COLORS.length / DIGITS - 1;

const AFTER = new Color();

function colorAt(index: number, into: Color): Color {
  const from = DIGITS * Math.min(LAST, index);
  return into.set(`#${COLORS.slice(from, from + DIGITS)}`);
}

/** The light that the reel gives this many seconds after its start. */
export function reelLight(seconds: number, into: Color): Color {
  const place = Math.max(0, seconds * PACE - 0.5);
  const index = Math.floor(place);
  return colorAt(index, into).lerp(colorAt(index + 1, AFTER), place - index);
}
