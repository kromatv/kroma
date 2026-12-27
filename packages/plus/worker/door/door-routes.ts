import { b64url, bounded, fromB64urlOrNull, sealedKind } from '@kromatv/relay-grant';
import { type Context, Hono } from 'hono';
import { csrf } from 'hono/csrf';
import { NONCE, secureHeaders, type SecureHeadersVariables } from 'hono/secure-headers';
import { z } from 'zod';
import { hashOf } from '../licence-key';
import { Assertion, passkeyOf, signedChallenge } from './assertion';
import { doorPage } from './door-page';
import { d1Keyring } from './keyring';
import { type DoorEnv, leave, stay } from './session';

interface Door {
  Bindings: DoorEnv;
  Variables: Required<SecureHeadersVariables>;
}

const MAX_FORM_BYTES = 8 * 1024;
const CHALLENGE_SECS = 5 * 60;
const ES256 = -7;

const nowSecs = () => Math.floor(Date.now() / 1000);

const Challenge = sealedKind('kroma-plus/operator/challenge', z.object({ e: z.number() }));

function written(text: string, context: z.RefinementCtx): unknown {
  try {
    return JSON.parse(text);
  } catch {
    context.addIssue('not JSON');
    return z.NEVER;
  }
}

const EnterForm = z.object({ credential: z.string().transform(written).pipe(Assertion) });

const Registration = z.object({
  id: z.string().nonempty(),
  response: z.object({ publicKey: z.string() }),
});

const JoinForm = z.object({
  credential: z.string().transform(written).pipe(Registration),
  invitation: z.string().nonempty(),
});

const onlyItself = secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'none'"],
    styleSrc: [NONCE],
    fontSrc: ["'self'"],
    scriptSrc: [NONCE],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
    baseUri: ["'none'"],
  },
});

const nonceOf = (c: Context<Door>) => c.get('secureHeadersNonce');

const encoded = (text: string) => b64url(new TextEncoder().encode(text));

async function askToSign(c: Context<Door>, problem?: string) {
  const challenge = await Challenge.seal(c.env.PASS_SEED, { e: nowSecs() + CHALLENGE_SECS });
  const page = doorPage({
    nonce: nonceOf(c),
    action: '/operator/door',
    button: 'Sign in with your passkey',
    title: 'Licences',
    about: 'Only the people who run the service come in.',
    asked: {
      challenge: encoded(challenge),
      rpId: new URL(c.env.PUBLIC_URL).hostname,
      userVerification: 'required',
      timeout: CHALLENGE_SECS * 1000,
    },
    problem,
  });
  return c.html(page, problem ? 401 : 200);
}

function askToJoin(c: Context<Door>, problem?: string) {
  const page = doorPage({
    nonce: nonceOf(c),
    action: '/operator/door/join',
    button: 'Make a passkey',
    title: 'Add this device',
    about: 'This device will open the page from now on.',
    asked: {
      challenge: b64url(crypto.getRandomValues(new Uint8Array(32))),
      rp: { id: new URL(c.env.PUBLIC_URL).hostname, name: 'KROMA+' },
      user: { id: encoded('operator'), name: 'KROMA+ operator', displayName: 'KROMA+ operator' },
      pubKeyCredParams: [{ type: 'public-key', alg: ES256 }],
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      attestation: 'none',
    },
    problem,
  });
  return c.html(page, problem ? 400 : 200);
}

async function whoSigned(c: Context<Door>): Promise<string | null> {
  const form = EnterForm.safeParse(await c.req.parseBody());
  if (!form.success) {
    return null;
  }
  const { credential } = form.data;
  const publicKey = await d1Keyring(c.env.PLUS_DB).publicKeyOf(credential.id);
  const key = publicKey && (await passkeyOf(publicKey));
  const { origin } = new URL(c.env.PUBLIC_URL);
  const signed = key && (await signedChallenge(credential, key, origin));
  const challenge = signed && fromB64urlOrNull(signed);
  const text = challenge && new TextDecoder().decode(challenge);
  return text && (await Challenge.open(c.env.PASS_SEED, text, nowSecs())) ? credential.id : null;
}

async function letIn(c: Context<Door>): Promise<boolean> {
  const form = JoinForm.safeParse(await c.req.parseBody());
  if (!form.success) {
    return false;
  }
  const { credential, invitation } = form.data;
  const { id, response } = credential;
  if (!(await passkeyOf(response.publicKey))) {
    return false;
  }
  const keyring = d1Keyring(c.env.PLUS_DB);
  await keyring.add({ id, publicKey: response.publicKey }, await hashOf(invitation), nowSecs());
  return (await keyring.publicKeyOf(id)) === response.publicKey;
}

/** Where the operator signs in, and where an invitation makes a passkey. */
export function doorRoutes() {
  const routes = new Hono<Door>();
  routes.use('*', csrf(), onlyItself, bounded(MAX_FORM_BYTES));
  routes.get('/', (c) => askToSign(c));
  routes.post('/', async (c) => {
    const passkey = await whoSigned(c);
    if (!passkey) {
      return askToSign(c, 'This passkey does not open the page.');
    }
    await stay(c, passkey);
    return c.redirect('/operator', 303);
  });
  routes.get('/join', (c) => askToJoin(c));
  routes.post('/join', async (c) =>
    (await letIn(c))
      ? c.redirect('/operator/door', 303)
      : askToJoin(c, 'This invitation was used already, or is over.'),
  );
  routes.post('/leave', (c) => {
    leave(c);
    return c.redirect('/operator/door', 303);
  });
  return routes;
}
