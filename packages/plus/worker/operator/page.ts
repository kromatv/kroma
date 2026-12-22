import { html } from 'hono/html';
import { lockup } from '../look/lockup';
import { shell } from '../look/shell';
import { PlanId } from '../plans';
import type { Standing } from '../standing';
import { daysChart } from './chart';
import { bytesText, dateText } from './figures';
import { licenceCard, STATE_NAMES } from './licence-card';
import { DRAWN_DAYS, type Overview } from './overview';

/** What was just done: a licence key that is shown this once, what a buyer gets back, or why
 *  nothing changed. */
export type Notice = { newKey: string } | { paidBack: string } | { refused: string };

/** What the page is drawn from. `nonce` is the one its style sheet is allowed under. */
export interface Page {
  overview: Overview;
  nonce: string;
  notice?: Notice;
}

const STATES: readonly Standing['state'][] = ['active', 'slowed', 'blocked', 'ended'];

const grantForm = () =>
  html`<button class="main" popovertarget="give">Give a licence</button>
    <div class="sheet" id="give" popover>
      <header>
        <h2>Give a licence</h2>
        <button class="quiet" popovertarget="give" popovertargetaction="hide">Close</button>
      </header>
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
    </div>`;

function told(notice: Notice) {
  if ('newKey' in notice) {
    return html`<h2>The licence key</h2>
      <p><code>${notice.newKey}</code></p>
      <p class="dim">It is shown this once and stored as a hash.</p>`;
  }
  if ('refused' in notice) {
    return html`<h2>Nothing changed</h2>
      <p>${notice.refused}</p>`;
  }
  return html`<h2>${notice.paidBack} paid back</h2>
    <p class="dim">The licence ends as soon as Stripe announces it, within a minute.</p>`;
}

const month = ({ month: since, usedBytes, days }: Overview) =>
  html`<section class="card month">
    <div>
      <p class="dim">Since ${dateText(Date.parse(since) / 1000)}</p>
      <strong>${bytesText(usedBytes)}</strong>
      <p class="dim">through the relay</p>
    </div>
    ${daysChart(days, `Traffic of the last ${DRAWN_DAYS} days, every licence together`)}
  </section>`;

const states = ({ states: counted }: Overview) =>
  html`<div class="states">
    ${STATES.map(
      (state) =>
        html`<div class="card">
          <strong>${counted[state]}</strong><span class="dim">${STATE_NAMES[state]}</span>
        </div>`,
    )}
  </div>`;

const licences = ({ lines }: Overview) =>
  lines.length === 0
    ? html`<p class="card empty dim">No licence yet.</p>`
    : html`<ul class="licences">
        ${lines.map(licenceCard)}
      </ul>`;

/** The operator's page: every licence with its traffic, and what can be done to it. */
export function operatorPage({ overview, nonce, notice }: Page) {
  return shell({
    nonce,
    body: html`<main>
      <div class="bar">
        ${lockup()} ${grantForm()}
        <form method="post" action="/operator/door/leave">
          <button class="quiet">Sign out</button>
        </form>
      </div>
      ${notice && html`<section class="card ring notice" role="status">${told(notice)}</section>`}
      ${month(overview)} ${states(overview)}
      <h1>Licences</h1>
      ${licences(overview)}
    </main>`,
  });
}
