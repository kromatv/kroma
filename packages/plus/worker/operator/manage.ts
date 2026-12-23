import { html } from 'hono/html';
import type { Line } from './overview';

const title = ({ note, id }: Line) => note || id;

interface Act {
  name: string;
  note: string;
  verb: 'hold' | 'key' | 'name' | 'refund';
}

const act = ({ name, note, verb }: Act, { id }: Line, fields: ReturnType<typeof html>) =>
  html`<section>
    <h3>${name}</h3>
    <p class="dim">${note}</p>
    <form method="post" action="/operator/licences/${id}/${verb}">${fields}</form>
  </section>`;

const HOLD: Act = {
  name: 'Slow down or block',
  note: "The server's administrator reads the reason.",
  verb: 'hold',
};

const NEW_KEY: Act = {
  name: 'New key',
  note: 'The old one stops working. The server that uses the licence keeps it.',
  verb: 'key',
};

const TAKE_BACK: Act = {
  name: 'Take the name back',
  note: 'The server goes by its own address again. Nobody can have this name for a year.',
  verb: 'name',
};

const REFUND: Act = {
  name: 'Pay back',
  note: 'The money goes back the way it came. This cannot be undone.',
  verb: 'refund',
};

function holdFields({ view }: Line) {
  const isHeld = view.standing.state === 'blocked' || 'reason' in view.standing;
  return html`<label>Reason<input name="reason" required maxlength="500" /></label>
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
    </div>`;
}

const keyFields = html`<div class="row"><button>Give a new key</button></div>`;

const nameFields = (name: string) =>
  html`<div class="row">
    <button class="bad" name="name" value="${name}">Take ${name} back</button>
  </div>`;

const refundFields = html`<label class="check"
    ><input type="checkbox" required /> I know that the licence ends at once</label
  >
  <div class="row">
    <button class="bad" name="share" value="everything">Pay back the latest payments</button>
    <button class="bad" name="share" value="unused">Pay back the months that are left</button>
  </div>`;

/** The button of a licence, and the sheet it opens with all that can be done to it. */
export function manage(line: Line) {
  const { name } = line.view;
  const sheet = `manage-${line.id}`;
  return html`<button popovertarget="${sheet}">Manage</button>
    <div class="sheet" id="${sheet}" popover>
      <header>
        <h2>${title(line)}</h2>
        <button class="quiet" popovertarget="${sheet}" popovertargetaction="hide">Close</button>
      </header>
      ${act(HOLD, line, holdFields(line))} ${act(NEW_KEY, line, keyFields)}
      ${name && act(TAKE_BACK, line, nameFields(name))}
      ${line.customer && act(REFUND, line, refundFields)}
    </div>`;
}
