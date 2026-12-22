import { html, raw } from 'hono/html';
import type { HtmlEscapedString } from 'hono/utils/html';
import { STYLE } from './style';

/** What a page the operator sees is made of. `nonce` is the one its style sheet, and its script
 *  if it has one, are allowed under. */
export interface Shell {
  nonce: string;
  body: HtmlEscapedString | Promise<HtmlEscapedString>;
  script?: string;
}

/** A whole document around `body`, in KROMA's look. */
export function shell({ nonce, body, script }: Shell) {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <meta name="theme-color" content="#0a0a0c" />
        <title>KROMA+ licences</title>
        <style nonce="${nonce}">
          ${raw(STYLE)}
        </style>
      </head>
      <body>
        ${body}
        ${
          script &&
          html`<script nonce="${nonce}">
            ${raw(script)};
          </script>`
        }
      </body>
    </html>`;
}
