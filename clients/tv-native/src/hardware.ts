import { readClientHardware } from '@kromatv/tv/hardware';
import { cpuCores, freeMemoryBytes, memoryBytes } from '../modules/device-hardware';

export function clientHardware() {
  return readClientHardware({ cpuCores, memoryBytes, freeMemoryBytes });
}
