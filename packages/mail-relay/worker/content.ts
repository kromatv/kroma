import { pageBehind } from '@kromatv/site-meta';

const FORBIDDEN_TAG =
  /<\/?\s*(script|form|iframe|frame|frameset|object|embed|base|applet|svg|math|template|noscript|link)\b/i;
const FORBIDDEN_ATTR = /\b(srcset|formaction|ping|http-equiv|on[a-z]+)\s*=/i;
const URL_ATTR = /\b(href|src|action|background|poster)\s*=\s*/gi;
const URL_LIKE = /(?:https?:\/\/|www\.)[^\s"'<>()]+/gi;
const CSS_ESCAPE = /url\s*\(|@import\b|expression\s*\(|-moz-binding|behavior\s*:/i;

/** Where a message's links may lead. */
export type Allowed = (url: string) => boolean;

/** Any page on `origin`, or the link that opens one in the KROMA app: what a
 *  grant permits. */
export function onOrigin(origin: string): Allowed {
  const o = origin.toLowerCase();
  return (url) => {
    const u = url.trim().toLowerCase();
    const direct =
      u === o || u.startsWith(`${o}/`) || u.startsWith(`${o}?`) || u.startsWith(`${o}#`);
    return direct || pageBehind(u)?.origin === o;
  };
}

/** One link and no other: what an activation link permits. */
export function exactly(link: string): Allowed {
  return (url) => url.trim() === link;
}

// The attribute value that starts at `from`: a quoted run, else up to
// whitespace or the end of the tag. A character walk rather than a pattern, so
// a value of any length is read in one pass.
function attributeValue(html: string, from: number): string {
  const quote = html[from];
  if (quote === '"' || quote === "'") {
    const end = html.indexOf(quote, from + 1);
    return end === -1 ? html.slice(from + 1) : html.slice(from + 1, end);
  }
  let end = from;
  while (end < html.length && !/[\s>]/.test(html.charAt(end))) {
    end++;
  }
  return html.slice(from, end);
}

const LEADS_AWAY = 'a link leads where this message may not';

const named = (found: RegExpExecArray) => String(found[1]).toLowerCase();

function refuseMarkup(html: string): string | null {
  const tag = FORBIDDEN_TAG.exec(html);
  if (tag) {
    return `html: <${named(tag)}> is not allowed`;
  }
  if (CSS_ESCAPE.test(html)) {
    return 'html: css that loads or runs is not allowed';
  }
  const attr = FORBIDDEN_ATTR.exec(html);
  return attr ? `html: ${named(attr)} is not allowed` : null;
}

const linkAttributes = (html: string) =>
  [...html.matchAll(URL_ATTR)]
    .map((found) => attributeValue(html, found.index + found[0].length).trim())
    .filter((url) => !url.toLowerCase().startsWith('cid:'));

const spelledLinks = (body: string) => [...body.matchAll(URL_LIKE)].map(([url]) => url);

/**
 * Why a message may not leave, or `null` when it may. Every link, in the html
 * and in the text, must be one `allowed` says; nothing in the html may run,
 * submit, embed or redirect.
 *
 * Attributes are matched over the whole document rather than tag by tag: a
 * `>` smuggled into one attribute value would otherwise end the "tag" early
 * and hide the attributes after it from the scan, while a mail client parses
 * them fine. The price is that prose spelled like an attribute (`one=two`)
 * is refused too, and the server falls back to hand delivery.
 */
export function refuseContent(allowed: Allowed, text: string, html: string): string | null {
  const markup = refuseMarkup(html);
  if (markup) {
    return markup;
  }
  if (![...linkAttributes(html), ...spelledLinks(html)].every(allowed)) {
    return `html: ${LEADS_AWAY}`;
  }
  return spelledLinks(text).every(allowed) ? null : `text: ${LEADS_AWAY}`;
}
