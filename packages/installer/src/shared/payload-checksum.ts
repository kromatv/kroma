/** The checksum an adb or sdb message header carries: the sum of its payload's bytes. */
export function payloadChecksum(payload: Buffer): number {
  let sum = 0;
  for (const byte of payload) {
    sum = (sum + byte) >>> 0;
  }
  return sum;
}
