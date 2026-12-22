import type { AddressReading } from './use-address-probe.hook';

export type AddressReach = 'unknown' | 'checking' | 'unreachable' | 'secure' | 'insecure';

export function addressReach({ probing, answer }: AddressReading): AddressReach {
  if (probing) {
    return 'checking';
  }
  if (!answer) {
    return 'unknown';
  }
  if (!answer.origin) {
    return 'unreachable';
  }
  return answer.origin.secure ? 'secure' : 'insecure';
}
