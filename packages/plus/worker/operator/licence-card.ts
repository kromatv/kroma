import { html } from 'hono/html';
import type { Standing } from '../standing';
import { daysChart, meter } from './chart';
import { bytesText, dateText, speedText } from './figures';
import { manage } from './manage';
import { DRAWN_DAYS, type Line } from './overview';

/** What each state of a licence is called on the page. */
export const STATE_NAMES: Record<Standing['state'], string> = {
  active: 'Active',
  slowed: 'Slowed',
  blocked: 'Blocked',
  ended: 'Ended',
};

const WHY = {
  volume: 'the month is used up',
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

function usage({ used, included }: Line['view']['traffic']) {
  const month = included === null ? '' : ` of ${bytesText(included)}`;
  return html`<div class="usage">
    <p>${bytesText(used)}${month}</p>
    ${included && meter(used, included)}
  </div>`;
}

function term({ paidUntil, renews }: Line['view']): string {
  if (paidUntil === null) {
    return 'for life';
  }
  return `${renews ? 'renews on' : 'paid until'} ${dateText(paidUntil)}`;
}

const payer = (customer: string) =>
  html`,
    <a href="https://dashboard.stripe.com/customers/${customer}" rel="noreferrer">${customer}</a>`;

/** One licence of the operator's list: whose it is, how it stands, and what it used. */
export function licenceCard(line: Line) {
  const { id, note, view, isInUse, days, customer } = line;
  const { state } = view.standing;
  return html`<li class="card licence">
    <div>
      <div class="title">
        <h2>${note || id}</h2>
        <span class="state ${state}">${STATE_NAMES[state]}</span>
        <span class="dim">${standingText(view.standing)}</span>
      </div>
      <p class="dim">
        ${note && `${id}, `}${view.plan}, ${isInUse ? 'in use' : 'on no server'},
        ${term(view)}${customer && payer(customer)}
      </p>
    </div>
    ${usage(view.traffic)} ${daysChart(days, `Traffic of the last ${DRAWN_DAYS} days`)}
    ${manage(line)}
  </li>`;
}
