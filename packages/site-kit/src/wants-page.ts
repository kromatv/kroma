const LINK_PREVIEW =
  /facebookexternalhit|facebot|twitterbot|slackbot|discordbot|linkedinbot|telegrambot|whatsapp|redditbot|skypeuripreview|cardyb|mastodon|pinterest|embedly|iframely/i;

/**
 * Whether a request to an address that also answers with data wants the page: a
 * browser, or an app fetching the preview of a shared link, most of which accept
 * anything and would show no picture for the data.
 */
export function wantsPage(headers: Headers): boolean {
  return (
    (headers.get('accept') ?? '').includes('text/html') ||
    LINK_PREVIEW.test(headers.get('user-agent') ?? '')
  );
}
