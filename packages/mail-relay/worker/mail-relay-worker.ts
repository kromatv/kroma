// KROMA mail relay: a Cloudflare Worker at mail.kroma.tv. It carries, checks and authorises;
// it writes nothing. A self-hosted server is public code, so nothing it holds can
// authenticate it and an open mailer under kroma.tv would be everyone's spam cannon. So a
// server registers an identity bound to its origin, signs every call, and a person with a
// mailbox activates it: until then the only message it may send is that question, to that
// mailbox. Once active it sends like it would over SMTP, to any mailbox that has not opted
// out, and every message carries the relay's own opt-out link. Routes: POST /v1/register,
// POST /v1/activate, POST /v1/send, GET+POST /confirm/:blob, GET+POST /block/:blob, GET /health.

import { bounded, jsonBody, type RateLimit } from '@kromatv/relay-grant';
import { Hono } from 'hono';
import { askToBlock, askToConfirm, block, confirm } from './clicked-links';
import { printable } from './deliver';
import { type Call, callerOf, type Env } from './env';
import { mintActivation } from './mint-activation';
import { refusal, refuse } from './refusal';
import { registerOrigin } from './register-origin';
import { RegisterRequest, SignedRequest } from './schemas';
import { sendMessage } from './send-message';

const MAX_SMALL_BYTES = 8 * 1024;
const MAX_SEND_BYTES = 256 * 1024;

const app = new Hono<{ Bindings: Env }>();

app.onError((err, c) => {
  console.error(JSON.stringify({ event: 'relay.unhandled', message: printable(String(err)) }));
  return c.json({ error: 'internal error' }, 500);
});

app.notFound((c) => c.json({ error: 'not found' }, 404));

app.use('/v1/register', bounded(MAX_SMALL_BYTES));
app.use('/v1/activate', bounded(MAX_SMALL_BYTES));
app.use('/v1/send', bounded(MAX_SEND_BYTES));

const over = async (limit: RateLimit, c: Call) =>
  !(await limit.limit({ key: callerOf(c) })).success;

app.get('/health', (c) => c.json({ ok: true, email: Boolean(c.env.EMAIL) }));

app.post('/v1/register', jsonBody(RegisterRequest), async (c) => {
  if (await over(c.env.ENROL_IP, c)) {
    return refuse(c, refusal(429, 'too many registrations'));
  }
  const answer = await registerOrigin(c.env, c.req.valid('json'));
  return 'status' in answer ? refuse(c, answer) : c.json(answer);
});

app.post('/v1/activate', jsonBody(SignedRequest), async (c) => {
  if (await over(c.env.ENROL_IP, c)) {
    return refuse(c, refusal(429, 'too many activation requests'));
  }
  const address = c.req.header('cf-connecting-ip') ?? '';
  const answer = await mintActivation(c.env, c.req.valid('json'), address);
  return 'status' in answer ? refuse(c, answer) : c.json(answer);
});

app.post('/v1/send', jsonBody(SignedRequest), async (c) => {
  if (await over(c.env.SEND_IP, c)) {
    return refuse(c, refusal(429, 'too many sends'));
  }
  const refused = await sendMessage(c.env, c.req.valid('json'), callerOf(c));
  return refused ? refuse(c, refused) : c.json({ delivered: true });
});

app.get('/confirm/:blob', (c) => askToConfirm(c, c.req.param('blob')));
app.post('/confirm/:blob', (c) => confirm(c, c.req.param('blob')));
app.get('/block/:blob', (c) => askToBlock(c, c.req.param('blob')));
app.post('/block/:blob', (c) => block(c, c.req.param('blob')));

export default app;
