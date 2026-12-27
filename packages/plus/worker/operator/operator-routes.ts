import { bounded, firstIssue } from '@kromatv/relay-grant';
import { type Context, Hono } from 'hono';
import { csrf } from 'hono/csrf';
import { NONCE, secureHeaders, type SecureHeadersVariables } from 'hono/secure-headers';
import type { z } from 'zod';
import { type BillingEnv, tillOf } from '../billing/billing-routes';
import { giveBack } from '../billing/give-back';
import { type DoorEnv, signedIn } from '../door/session';
import { newGrant } from '../grant';
import { hashOf, newLicenceKey } from '../licence-key';
import { chosenStore } from '../names/chosen-store';
import { follow, type NamesEnv } from '../names/names';
import { moneyText } from './figures';
import { GiveBackForm, GrantForm, HoldForm, TakeBackForm } from './forms';
import { d1Ledger } from './ledger';
import { overviewOf } from './overview';
import { type Notice, operatorPage } from './page';

interface Operator {
  Bindings: DoorEnv & BillingEnv & NamesEnv;
  Variables: Required<SecureHeadersVariables>;
}

const MAX_FORM_BYTES = 4 * 1024;

const nowSecs = () => Math.floor(Date.now() / 1000);

const onlyItself = secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'none'"],
    styleSrc: [NONCE],
    fontSrc: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
    baseUri: ["'none'"],
  },
});

async function show(c: Context<Operator>, notice?: Notice) {
  const overview = await overviewOf(d1Ledger(c.env.PLUS_DB), nowSecs());
  const nonce = c.get('secureHeadersNonce');
  return c.html(operatorPage({ overview, nonce, notice }));
}

function refuse(c: Context<Operator>, status: 400 | 409, refused: string) {
  c.status(status);
  return show(c, { refused });
}

async function filled<T>(c: Context<Operator>, form: z.ZodType<T>) {
  const read = form.safeParse(await c.req.parseBody());
  return read.success ? { data: read.data } : { refused: firstIssue(read.error) };
}

function licenceForms(routes: Hono<Operator>) {
  routes.post('/licences', async (c) => {
    const { data, refused } = await filled(c, GrantForm);
    if (!data) {
      return refuse(c, 400, refused);
    }
    const granted = await newGrant(data, nowSecs());
    await d1Ledger(c.env.PLUS_DB).add(granted);
    return show(c, { newKey: granted.key });
  });
  routes.post('/licences/:id/hold', async (c) => {
    const { data, refused } = await filled(c, HoldForm);
    if (data === undefined) {
      return refuse(c, 400, refused);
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

function nameForm(routes: Hono<Operator>) {
  routes.post('/licences/:id/name', async (c) => {
    const { data, refused } = await filled(c, TakeBackForm);
    if (!data) {
      return refuse(c, 400, refused);
    }
    const now = nowSecs();
    const chosen = chosenStore(c.env.PLUS_DB);
    if (!(await chosen.takeBack(c.req.param('id'), data.name, now))) {
      return refuse(c, 409, 'The licence no longer has this name.');
    }
    await follow(c.env, null, now);
    return c.redirect('/operator', 303);
  });
}

function refundForm(routes: Hono<Operator>) {
  routes.post('/licences/:id/refund', async (c) => {
    const { data, refused } = await filled(c, GiveBackForm);
    if (!data) {
      return refuse(c, 400, refused);
    }
    const till = tillOf(c.env);
    const subscription = await d1Ledger(c.env.PLUS_DB).subscriptionOf(c.req.param('id'));
    if (!till || !subscription) {
      return refuse(c, 409, 'Nobody paid for this licence.');
    }
    const given = await giveBack(till.stripe, { ...data, subscription, now: nowSecs() });
    return given
      ? show(c, { paidBack: moneyText(given) })
      : refuse(c, 409, 'There is nothing left to pay back.');
  });
}

/** The page the person who runs the service reads and changes licences on. */
export function operatorRoutes() {
  const routes = new Hono<Operator>();
  routes.use('*', signedIn, csrf(), onlyItself, bounded(MAX_FORM_BYTES));
  routes.get('/', (c) => show(c));
  licenceForms(routes);
  nameForm(routes);
  refundForm(routes);
  return routes;
}
