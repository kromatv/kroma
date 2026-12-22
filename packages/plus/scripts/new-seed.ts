import { z } from 'zod';

const Jwk = z.object({ d: z.string(), x: z.string() });

const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
const { d, x } = Jwk.parse(await crypto.subtle.exportKey('jwk', pair.privateKey));

console.error(`public key: ${x}`);
console.log(d);
