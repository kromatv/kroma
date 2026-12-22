import { html, raw } from 'hono/html';
import { PlanId } from '../plans';
import type { Standing } from '../standing';
import { daysChart, meter } from './chart';
import { bytesText, dateText, speedText } from './figures';
import { DRAWN_DAYS, type Line, type Overview } from './overview';
import { STYLE } from './style';

/** What was just done: a licence key that is shown this once, or what a buyer gets back. */
export type Notice = { newKey: string } | { paidBack: string };

/** What the page is drawn from. `nonce` is the one its style sheet is allowed under. */
export interface Page {
  overview: Overview;
  nonce: string;
  notice?: Notice;
}

const STATE_NAMES: Record<Standing['state'], string> = {
  active: 'Active',
  slowed: 'Slowed',
  blocked: 'Blocked',
  ended: 'Ended',
};

const WHY = {
  volume: 'the month is used up',
  accounts: 'too many accounts',
  operator: 'slowed by hand',
};

function standingText(standing: Standing): string {
  if (standing.state === 'active') {
    return speedText(standing.bps);
  }
  if (standing.state === 'slowed') {
    return `${speedText(standing.bps)}, ${standing.reason ?? WHY[standing.why]}`;
  }
  return standing.state === 'blocked' ? standing.reason : 'not renewed';
}

const outOf = (used: string, included: string | null) =>
  included === null ? used : `${used} of ${included}`;

function usage({ view }: Line) {
  const { accounts, traffic } = view;
  const month = traffic.included === null ? null : bytesText(traffic.included);
  const seats = accounts.included === null ? null : String(accounts.included);
  return html`<div>
    <p>${outOf(bytesText(traffic.used), month)}</p>
    ${traffic.included && meter(traffic.used, traffic.included)}
    <p class="dim">
      ${accounts.count === null ? 'Accounts not counted yet' : `${outOf(String(accounts.count), seats)} accounts`}
    </p>
  </div>`;
}

const refundForm = (id: string) =>
  html`<form method="post" action="/operator/licences/${id}/refund">
    <button class="bad" name="share" value="everything">Pay back the last payment</button>
    <button class="bad" name="share" value="unused">Pay back the months that are left</button>
    <p class="dim">Either one ends the licence at once. The money goes back the way it came.</p>
  </form>`;

function holdForm({ id, view }: Line) {
  const isHeld = view.standing.state === 'blocked' || 'reason' in view.standing;
  return html`<form method="post" action="/operator/licences/${id}/hold">
    <label
      >Reason, which the server's administrator reads<input name="reason" required maxlength="500"
    /></label>
    <label
      >Speed in Mb/s<input name="megabits" type="number" min="0.1" max="1000" step="0.1" value="4"
    /></label>
    <button name="act" value="slow">Slow down</button>
    <button class="bad" name="act" value="block">Block</button>
    ${isHeld && html`<button name="act" value="release" formnovalidate>Let go</button>`}
  </form>`;
}

function actions(line: Line) {
  const { id, customer } = line;
  return html`<details>
    <summary>Slow, block, give a new key${customer && ', pay back'}</summary>
    ${holdForm(line)}
    <form method="post" action="/operator/licences/${id}/key">
      <button>Give a new key</button>
      <p class="dim">The old one stops working. The server that uses the licence keeps it.</p>
    </form>
    ${customer && refundForm(id)}
  </details>`;
}

function term({ view: { paidUntil, renews }, customer }: Line): string {
  if (paidUntil === null) {
    return 'for life';
  }
  const until = `${renews ? 'renews on' : 'paid until'} ${dateText(paidUntil)}`;
  return customer ? `${until}, ${customer}` : until;
}

function licence(line: Line) {
  const { id, note, view, isInUse, days } = line;
  return html`<li class="card licence">
    <div>
      <h2>${note || id}</h2>
      <p class="dim">
        ${note && `${id}, `}${view.plan}, ${isInUse ? 'in use' : 'on no server'}, ${term(line)}
      </p>
      <p>
        <span class="state ${view.standing.state}">${STATE_NAMES[view.standing.state]}</span>
        <span class="dim">${standingText(view.standing)}</span>
      </p>
    </div>
    ${usage(line)} ${daysChart(days, `Traffic of the last ${DRAWN_DAYS} days`)} ${actions(line)}
  </li>`;
}

function totals({ usedBytes, states, month }: Overview) {
  const counted = Object.entries(states).map(
    ([state, count]) =>
      html`<div class="card"><strong>${count}</strong><span class="dim">${state}</span></div>`,
  );
  return html`<div class="totals">
    <div class="card">
      <strong>${bytesText(usedBytes)}</strong><span class="dim">since ${month}</span>
    </div>
    ${counted}
  </div>`;
}

const grantForm = () =>
  html`<section class="card">
    <h2>Give a licence</h2>
    <form method="post" action="/operator/licences">
      <label
        >Plan<select name="plan">
          ${PlanId.options.map((plan) => html`<option>${plan}</option>`)}
        </select></label
      >
      <label>Who it is for<input name="note" maxlength="500" /></label>
      <label>Until, empty for life<input name="until" type="date" /></label>
      <button class="main">Give</button>
    </form>
  </section>`;

const noticeCard = (notice: Notice) =>
  html`<section class="card notice" role="status">
    ${
      'newKey' in notice
        ? html`<h2>The licence key</h2>
            <p><code>${notice.newKey}</code></p>
            <p class="dim">It is shown this once and stored as a hash.</p>`
        : html`<h2>${notice.paidBack} paid back</h2>
            <p class="dim">The licence ends as soon as Stripe announces it, within a minute.</p>`
    }
  </section>`;

/** The operator's page: every licence with its traffic, and what can be done to it. */
export function operatorPage({ overview, nonce, notice }: Page) {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <title>KROMA+ licences</title>
        <style nonce="${nonce}">
          ${raw(STYLE)}
        </style>
      </head>
      <body>
        <main>
          <h1>KROMA+ licences</h1>
          <form method="post" action="/operator/door/leave"><button>Sign out</button></form>
          ${notice && noticeCard(notice)} ${totals(overview)}
          <ul class="licences">
            ${overview.lines.map(licence)}
          </ul>
          ${grantForm()}
        </main>
      </body>
    </html>`;
}
