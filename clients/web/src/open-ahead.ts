import type { OpeningFiles } from '@kromatv/bundler/boot-parts';
import { loadLocalePref } from '@kromatv/client';
import { holdsSession } from '@kromatv/client/accounts';
import { deviceLanguageTags, matchLocale } from '@kromatv/i18n/locales';
import { splashPicture } from '#web/shared/lib/accounts/splash-picture';
import { askAhead } from '#web/shared/lib/connection/answers-ahead';
import { bootPictureCss } from '#web/shared/ui/page/boot-picture';

declare const PAGE_FILES: OpeningFiles;

const AT_SIGN_IN = new Set(['/', '/login']);

function readerLanguage(): string | undefined {
  const offered = Object.keys(PAGE_FILES.ahead.words);
  const wanted = [loadLocalePref(), ...deviceLanguageTags()].flatMap((tag) => tag ?? []);
  return wanted.map((tag) => matchLocale(offered, tag)).find((code) => code !== null) ?? undefined;
}

function preload(link: Partial<HTMLLinkElement>): void {
  document.head.append(Object.assign(document.createElement('link'), link));
}

type Priority = HTMLLinkElement['fetchPriority'];

function preloadScripts(files: readonly string[], fetchPriority: Priority): void {
  files.forEach((href) => preload({ rel: 'modulepreload', href, fetchPriority }));
}

async function drawBehindLockup(src: string): Promise<void> {
  preload({ rel: 'preload', as: 'image', href: src, fetchPriority: 'high' });
  const picture = new Image();
  picture.src = src;
  await picture.decode();
  const rules = document.createElement('style');
  rules.textContent = bootPictureCss(src, { width: innerWidth, height: innerHeight });
  document.head.append(rules);
}

function openSignIn(): void {
  const language = readerLanguage();
  const headers = language ? { 'Accept-Language': language } : undefined;
  const [draw] = crypto.getRandomValues(new Uint32Array(1));
  const picture = splashPicture({ backdropUrl: `/api/images/splash/${draw}` });
  drawBehindLockup(picture).catch(() => undefined);
  askAhead('/api/splash', { headers, search: `?draw=${draw}` });
  askAhead('/api/auth/config', { headers });
  preloadScripts(PAGE_FILES.boot, 'high');
  const { scripts, words } = PAGE_FILES.ahead;
  const files = [...scripts, ...(words[language ?? ''] ?? [])];
  window.addEventListener('load', () => preloadScripts(files, 'auto'), { once: true });
}

if (AT_SIGN_IN.has(location.pathname) && !holdsSession()) {
  openSignIn();
} else {
  preloadScripts(PAGE_FILES.boot, 'high');
  preloadScripts(PAGE_FILES.later, 'low');
}
