import { type AccessSettings, administrators, bounded, firstIssue } from '@kromatv/relay-grant';
import { type Context, Hono } from 'hono';
import { csrf } from 'hono/csrf';
import { NONCE, secureHeaders, type SecureHeadersVariables } from 'hono/secure-headers';
import type { z } from 'zod';
import { type BillingEnv, tillOf } from '../billing/billing-routes';
import { giveBack } from '../billing/give-back';
import { newGrant } from '../grant';
import { hashOf, newLicenceKey } from '../licence-key';
import { moneyText } from './figures';
import { GiveBackForm, GrantForm, HoldForm } from './forms';
import { d1Ledger } from './ledger';
import { overviewOf } from './overview';
import { type Notice, operatorPage } from './page';

interface Operator {
  Bindings: AccessSettings & BillingEnv;
  Variables: SecureHeadersVariables & { administrator: string };
}

const MAX_FORM_BYTES = 4 * 1024;

const nowSecs = () => Math.floor(Date.now() / 1000);

const onlyItself = secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'none'"],
    styleSrc: [NONCE],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
    baseUri: ["'none'"],
  },
});

async function show(c: Context<Operator>, notice?: Notice) {
  const overview = await overviewOf(d1Ledger(c.env.PLUS_DB), nowSecs());
  const nonce = c.get('secureHeadersNonce') ?? '';
  return c.html(operatorPage({ overview, nonce, administrator: c.get('administrator'), notice }));
}

async function filled<T>(c: Context<Operator>, form: z.ZodType<T>) {
  const read = form.safeParse(await c.req.parseBody());
  return read.success ? { data: read.data } : { refused: firstIssue(read.error) };
}

function licenceForms(routes: Hono<Operator>) {
  routes.post('/licences', async (c) => {
    const { data, refused } = await filled(c, GrantForm);
    if (!data) {
      return c.text(refused, 400);
    }
    const granted = await newGrant(data, nowSecs());
    await d1Ledger(c.env.PLUS_DB).add(granted);
    return show(c, { newKey: granted.key });
  });
  routes.post('/licences/:id/hold', async (c) => {
    const { data, refused } = await filled(c, HoldForm);
    if (data === undefined) {
      return c.text(refused, 400);
    }
    await d1Ledger(c.env.PLUS_DB).hold(c.req.param('id'), data);
    return c.redirect('/operator', 303);
  });
  routes.post('/licences/:id/key', async (c) => {
    const key = newLicenceKey();
    await d1Ledger(c.env.PLUS_DB).changeKey(c.req.param('id'), await hashOf(key));
    return show(c, { newKey: key });
  });
}

function refundForm(routes: Hono<Operator>) {
  routes.post('/licences/:id/refund', async (c) => {
    const { data, refused } = await filled(c, GiveBackForm);
    if (!data) {
      return c.text(refused, 400);
    }
    const till = tillOf(c.env);
    const subscription = await d1Ledger(c.env.PLUS_DB).subscriptionOf(c.req.param('id'));
    if (!till || !subscription) {
      return c.text('Nobody paid for this licence.', 409);
    }
    const given = await giveBack(till.stripe, { ...data, subscription, now: nowSecs() });
    return given
      ? show(c, { paidBack: moneyText(given) })
      : c.text('There is nothing left to pay back.', 409);
  });
}

/** The page the person who runs the service reads and changes licences on. */
export function operatorRoutes() {
  const routes = new Hono<Operator>();
  routes.use('*', administrators('plus.access_denied'), csrf(), onlyItself);
  routes.use('*', bounded(MAX_FORM_BYTES));
  routes.get('/', (c) => show(c));
  licenceForms(routes);
  refundForm(routes);
  return routes;
}
