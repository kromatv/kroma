import { html } from 'hono/html';
import type { Line } from './overview';

const title = ({ note, id }: Line) => note || id;

function holdForm({ id, view }: Line) {
  const isHeld = view.standing.state === 'blocked' || 'reason' in view.standing;
  return html`<section>
    <h3>Slow down or block</h3>
    <p class="dim">The server's administrator reads the reason.</p>
    <form method="post" action="/operator/licences/${id}/hold">
      <label>Reason<input name="reason" required maxlength="500" /></label>
      <label
        >Speed in Mb/s, to slow down<input
          name="megabits"
          type="number"
          min="0.1"
          max="1000"
          step="0.1"
          value="4"
      /></label>
      <div class="row">
        <button name="act" value="slow">Slow down</button>
        <button class="bad" name="act" value="block">Block</button>
        ${isHeld && html`<button name="act" value="release" formnovalidate>Let go</button>`}
      </div>
    </form>
  </section>`;
}

const keyForm = ({ id }: Line) =>
  html`<section>
    <h3>New key</h3>
    <p class="dim">The old one stops working. The server that uses the licence keeps it.</p>
    <form method="post" action="/operator/licences/${id}/key">
      <div class="row"><button>Give a new key</button></div>
    </form>
  </section>`;

const refundForm = ({ id }: Line) =>
  html`<section>
    <h3>Pay back</h3>
    <p class="dim">The money goes back the way it came. This cannot be undone.</p>
    <form method="post" action="/operator/licences/${id}/refund">
      <label class="check"
        ><input type="checkbox" required /> I know that the licence ends at once</label
      >
      <div class="row">
        <button class="bad" name="share" value="everything">Pay back the last payment</button>
        <button class="bad" name="share" value="unused">Pay back the months that are left</button>
      </div>
    </form>
  </section>`;

/** The button of a licence, and the sheet it opens with all that can be done to it. */
export function manage(line: Line) {
  const sheet = `manage-${line.id}`;
  return html`<button popovertarget="${sheet}">Manage</button>
    <div class="sheet" id="${sheet}" popover>
      <header>
        <h2>${title(line)}</h2>
        <button class="quiet" popovertarget="${sheet}" popovertargetaction="hide">Close</button>
      </header>
      ${holdForm(line)} ${keyForm(line)} ${line.customer && refundForm(line)}
    </div>`;
}
