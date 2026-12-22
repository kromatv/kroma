const IPV6_GROUPS = 8;
const SUBSCRIBER_GROUPS = 4;

const groupsOf = (part: string | undefined) => (part ? part.split(':') : []);

/**
 * The network a caller's address stands for: an IPv4 address is itself, an
 * IPv6 address is its /64, because one subscriber holds a whole /64 and can
 * call from any address in it.
 */
export function networkOf(address: string): string {
  if (!address.includes(':')) {
    return address;
  }
  const [head, tail] = address.toLowerCase().split('::');
  const leading = groupsOf(head);
  const trailing = groupsOf(tail);
  const gap = Math.max(0, IPV6_GROUPS - leading.length - trailing.length);
  const groups =
    tail === undefined
      ? leading
      : [...leading, ...Array.from({ length: gap }, () => '0'), ...trailing];
  const prefix = groups.slice(0, SUBSCRIBER_GROUPS).map((group) => group.replace(/^0+(?=.)/, ''));
  return `${prefix.join(':')}::/64`;
}
