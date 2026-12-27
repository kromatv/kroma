import { expect, it } from 'vitest';
import { readClientHardware } from './hardware-readings';

const withheld = () => {
  throw new Error('withheld');
};

it.each([
  ['the shell will not say', withheld],
  ['rounds to no gigabyte at all', () => 1024],
])('reads no memory when it %s', (_, memoryBytes) => {
  const source = { cpuCores: () => 4, memoryBytes, freeMemoryBytes: withheld };

  const hardware = readClientHardware(source);

  expect(hardware).toEqual({ cpuCores: 4, memoryGb: null, memoryFreeGb: null });
});
