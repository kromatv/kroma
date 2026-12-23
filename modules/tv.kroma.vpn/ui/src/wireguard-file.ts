/** What a pasted or dropped WireGuard file says about itself, read before it is
 * saved so the page can name the server and refuse what is not a config. */
export interface WireGuardFile {
  valid: boolean;
  proton: { server: string | null; portForwarding: boolean } | null;
}

const PROTON_SERVER = /^[A-Z-]+#\d+$/;
const REQUIRED = ['[Interface]', '[Peer]', 'PrivateKey', 'PublicKey', 'Endpoint'];

const isPortForwarding = (comment: string): boolean => comment.startsWith('NAT-PMP');

function protonIn(comments: readonly string[]): WireGuardFile['proton'] {
  const server = comments.find((comment) => PROTON_SERVER.test(comment)) ?? null;
  const marks = comments.filter(isPortForwarding);
  if (!server && marks.length === 0 && !comments.some((one) => one.startsWith('Key for'))) {
    return null;
  }
  return { server, portForwarding: marks.some((mark) => mark.endsWith('= on')) };
}

export function readWireGuard(text: string): WireGuardFile {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  const valid = REQUIRED.every((prefix) => lines.some((line) => line.startsWith(prefix)));
  const comments = lines.filter((line) => line.startsWith('#')).map((line) => line.slice(1).trim());
  return { valid, proton: protonIn(comments) };
}
