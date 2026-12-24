import { describe, expect, it } from 'vitest';
import { wantsPage } from './wants-page';

describe('wantsPage', () => {
  it('gives the page to a browser', () => {
    expect(wantsPage(new Headers({ accept: 'text/html,application/xhtml+xml' }))).toBe(true);
  });

  it.each([
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'Mozilla/5.0 (Macintosh) Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0',
    'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
    'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
    'WhatsApp/2.23.20.0 A',
    'Mozilla/5.0 (compatible; Bluesky Cardyb/1.1; +mailto:support@bsky.app)',
  ])('gives the page to an app that draws a preview: %s', (agent) => {
    expect(wantsPage(new Headers({ accept: '*/*', 'user-agent': agent }))).toBe(true);
  });

  it.each(['kroma-server/0.1.40', 'curl/8.5.0'])('gives the data to %s', (agent) => {
    expect(wantsPage(new Headers({ accept: '*/*', 'user-agent': agent }))).toBe(false);
  });

  it('gives the data to a client that names nothing', () => {
    expect(wantsPage(new Headers())).toBe(false);
  });
});
