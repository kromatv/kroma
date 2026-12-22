import { colors, fonts } from '@kromatv/ui/tokens';
import { html, raw } from 'hono/html';
import { type Lang, type Words, wordsIn } from './words';

/** One button of a letter, and the line above it when there are several to tell apart. */
export interface Way {
  href: string;
  label?: string;
}

/** What a letter says, before it is laid out. */
export interface Letter {
  lang: Lang;
  subject: string;
  body: string;
  action: string;
  ways: readonly Way[];
  closing: readonly string[];
}

/** A letter as a mail client shows it, with its styles and without. */
export interface Written {
  subject: string;
  text: string;
  html: string;
}

/** A licence somebody asks a new key for: the page that makes it, and its number of accounts. */
export interface LostLicence {
  href: string;
  accounts: number | null;
}

const labelled = ({ accounts: label }: Words, { href, accounts }: LostLicence): Way =>
  accounts === null ? { href } : { href, label: label.replace('{accounts}', String(accounts)) };

/** The letter that carries the links somebody who lost their key asked for. */
export function lostKeyLetter(lang: Lang, licences: readonly LostLicence[]): Letter {
  const words = wordsIn(lang);
  return {
    lang,
    subject: words['lost.subject'],
    body: words['lost.body'],
    action: words['lost.action'],
    ways:
      licences.length > 1
        ? licences.map((licence) => labelled(words, licence))
        : licences.map(({ href }) => ({ href })),
    closing: [words['lost.expiry'], words.help],
  };
}

/** The letter that takes somebody who bought a licence on the site back to it. */
export function boughtLetter(lang: Lang, href: string): Letter {
  const words = wordsIn(lang);
  return {
    lang,
    subject: words['bought.subject'],
    body: words['bought.body'],
    action: words['bought.action'],
    ways: [{ href }],
    closing: [words['bought.keep'], words.help],
  };
}

const FONT = `font-family:'${fonts.ui}',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`;
const PAGE = `margin:0;padding:0;background-color:${colors.bg}`;
const CARD = `max-width:520px;width:100%;background-color:${colors.surface1};border-radius:16px;${FONT}`;
const NAME = `font-size:24px;font-weight:800;letter-spacing:-0.02em;color:${colors.text}`;
const BODY = `font-size:16px;line-height:1.6;color:${colors.text}`;
const LABEL = `padding-bottom:10px;font-size:14px;font-weight:600;color:${colors.text}`;
const BUTTON = `display:inline-block;padding:14px 34px;font-size:15px;font-weight:700;color:${colors.accentInk};background-color:${colors.accent};border-radius:12px;text-decoration:none`;
const SMALL = 'padding-top:12px;font-size:13px;line-height:1.6;color:#9B9B99';

const row = (padding: string, content: unknown) =>
  html`<tr>
    <td align="center" style="padding:${padding}">${content}</td>
  </tr>`;

const button = (action: string, { href, label }: Way) =>
  row(
    '28px 32px 0',
    html`${label ? html`<div style="${LABEL}">${label}</div>` : ''}<a
        href="${href}"
        style="${BUTTON}"
        >${action}</a
      >`,
  );

const laidOut = ({ lang, subject, body, action, ways, closing }: Letter) =>
  html`${raw('<!doctype html>')}
    <html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="dark" />
        <title>${subject}</title>
      </head>
      <body style="${PAGE}">
        <table
          role="presentation"
          width="100%"
          cellpadding="0"
          cellspacing="0"
          style="background-color:${colors.bg}"
        >
          <tr>
            <td align="center" style="padding:48px 16px">
              <table
                role="presentation"
                width="520"
                cellpadding="0"
                cellspacing="0"
                style="${CARD}"
              >
                ${row('36px 32px 0', html`<div dir="ltr" style="${NAME}">KROMA<span style="color:${colors.accent}">+</span></div>`)}
                ${row('24px 32px 0', html`<div style="${BODY}">${body}</div>`)}
                ${ways.map((way) => button(action, way))}
                ${row(
                  '24px 32px 36px',
                  closing.map((line) => html`<div style="${SMALL}">${line}</div>`),
                )}
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>`;

/** Lays `letter` out for a mail client. */
export async function written(letter: Letter): Promise<Written> {
  const { subject, body, action, ways, closing } = letter;
  const links = ways.map(({ href, label }) =>
    [label, `${action}: ${href}`].filter(Boolean).join('\n'),
  );
  return {
    subject,
    text: [body, ...links, ...closing].join('\n\n'),
    html: String(await laidOut(letter)),
  };
}
