import { html, raw } from 'hono/html';
import { STYLE } from '../operator/style';

const SCRIPT = `
const form = document.querySelector('form');
const said = document.querySelector('[role=status]');
const asked = JSON.parse(form.dataset.asked);
const signed = () =>
  'user' in asked
    ? navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(asked) })
    : navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(asked) });
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  said.textContent = '';
  try {
    form.elements.credential.value = JSON.stringify(await signed());
    form.elements.invitation.value = location.hash.slice(1);
    form.submit();
  } catch {
    said.textContent = 'Your device did not answer. Try again.';
  }
});
`;

/** One of the door's two pages: what it says, where its form goes, and what the browser is
 *  asked to sign or to make. */
export interface DoorPage {
  nonce: string;
  action: string;
  button: string;
  about: string;
  asked: unknown;
  problem?: string;
}

/** Draws a page of the door. Its script only passes a passkey's answer on to the form. */
export function doorPage({ nonce, action, button, about, asked, problem = '' }: DoorPage) {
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
          <p class="dim">${about}</p>
          <form method="post" action="${action}" data-asked="${JSON.stringify(asked)}">
            <input type="hidden" name="credential" />
            <input type="hidden" name="invitation" />
            <button class="main">${button}</button>
          </form>
          <p role="status">${problem}</p>
        </main>
        <script nonce="${nonce}">
          ${raw(SCRIPT)};
        </script>
      </body>
    </html>`;
}
