const IPV4_ROUTE = /^http:\/\/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{1,5})$/;
const PUBLIC_ROUTE = /^https:\/\/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const HOST = /^[a-z][a-z0-9+.-]*:\/\/(\[[^\]]*\]|[^/:?#]*)/i;

function isPrivateV4(octets: readonly number[]): boolean {
  const [a = -1, b = -1] = octets;
  if (octets.some((octet) => octet > 255)) {
    return false;
  }
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/** Whether `route` is a plain `http://<private IPv4>:<port>`, the shape a
 * direct route takes inside the house. */
export function isLanRoute(route: string): boolean {
  const match = IPV4_ROUTE.exec(route);
  if (!match) {
    return false;
  }
  const numbers = match.slice(1).map(Number);
  const port = numbers.pop() ?? 0;
  return port > 0 && port < 65536 && isPrivateV4(numbers);
}

/** Whether `route` is `https://<public IPv4>`, the shape a direct route takes
 * from the internet, where the certificate says who answers. */
export function isPublicRoute(route: string): boolean {
  const octets = (PUBLIC_ROUTE.exec(route) ?? []).slice(1).map(Number);
  const [first = 0] = octets;
  return (
    first > 0 &&
    first !== 127 &&
    first < 224 &&
    octets.every((octet) => octet <= 255) &&
    !isPrivateV4(octets)
  );
}

/** Whether `base` already reaches the server on its own network: a private
 * IPv4, loopback, `localhost` or a `.local` name. Such a client has nothing to
 * gain from a direct route. */
export function isLanBase(base: string): boolean {
  const host = HOST.exec(base)?.[1]?.toLowerCase() ?? '';
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    return true;
  }
  const octets = host.split('.').map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet))) {
    return false;
  }
  return octets[0] === 127 || isPrivateV4(octets);
}
