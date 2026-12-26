const IPV4_ROUTE = /^http:\/\/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{1,5})$/;
const PUBLIC_ROUTE = /^https:\/\/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const HOST = /^[a-z][a-z0-9+.-]*:\/\/(\[[^\]]*\]|[^/:?#]*)/i;

const PRIVATE_V4 = /^(?:10|172\.(?:1[6-9]|2\d|3[01])|192\.168)\./;
const NOT_A_HOST_V4 = /^(?:0|127|22[4-9]|2[3-5]\d)\./;
const LOCAL_NAME = /(?:^|\.)localhost$|\.local$/;

const isAddress = (octets: readonly number[]): boolean =>
  octets.length === 4 && octets.every((octet) => Number.isInteger(octet) && octet <= 255);

const isPrivateV4 = (octets: readonly number[]): boolean =>
  isAddress(octets) && PRIVATE_V4.test(octets.join('.'));

/** Whether `route` is a plain `http://<private IPv4>:<port>`, the shape a
 * direct route takes inside the house. */
export function isLanRoute(route: string): boolean {
  const match = IPV4_ROUTE.exec(route);
  if (!match) {
    return false;
  }
  const numbers = match.slice(1).map(Number);
  const port = Number(numbers.pop());
  return port > 0 && port < 65536 && isPrivateV4(numbers);
}

/** Whether `route` is `https://<public IPv4>`, the shape a direct route takes
 * from the internet, where the certificate says who answers. */
export function isPublicRoute(route: string): boolean {
  const octets = (PUBLIC_ROUTE.exec(route) ?? []).slice(1).map(Number);
  return isAddress(octets) && !NOT_A_HOST_V4.test(octets.join('.')) && !isPrivateV4(octets);
}

/** Whether `base` already reaches the server on its own network: a private
 * IPv4, loopback, `localhost` or a `.local` name. Such a client has nothing to
 * gain from a direct route. */
export function isLanBase(base: string): boolean {
  const host = HOST.exec(base)?.[1]?.toLowerCase() ?? '';
  const octets = host.split('.').map(Number);
  return LOCAL_NAME.test(host) || (isAddress(octets) && octets[0] === 127) || isPrivateV4(octets);
}
