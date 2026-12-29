import type { OpeningFiles } from '@kromatv/bundler/boot-parts';
import { loadLocalePref } from '@kromatv/client';
import { accessTokenHere, holdsSession } from '@kromatv/client/accounts';
import { deviceLanguageTags, matchLocale } from '@kromatv/i18n/locales';
import { splashPicture } from '#web/shared/lib/accounts/splash-picture';
import { homeAsks } from '#web/shared/lib/catalog/home-asks';
import { askAhead } from '#web/shared/lib/connection/answers-ahead';
import { asksOf } from '#web/shared/lib/connection/kept-asks';
import { askOnceSignedIn } from '#web/shared/lib/connection/session-ahead';
import { showLook } from '#web/shared/lib/look/show-look';
import { bootPictureCss } from '#web/shared/ui/page/boot-picture';

declare const PAGE_FILES: OpeningFiles<'signIn' | 'home'>;

const FILES_IN_ONE_STEP = 8;
const REPEATED_ASK_KEPT_MS = 8000;
const AT_SIGN_IN = new Set(['/', '/login']);

function readerLanguage(): string | undefined {
  const offered = Object.keys(PAGE_FILES.ahead.signIn.words);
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

function preloadInSteps(files: readonly string[]): void {
  preloadScripts(files.slice(0, FILES_IN_ONE_STEP), 'auto');
  if (files.length > FILES_IN_ONE_STEP) {
    setTimeout(preloadInSteps, 0, files.slice(FILES_IN_ONE_STEP));
  }
}

function drawBehindLockup(src: string): void {
  const rules = document.createElement('style');
  rules.textContent = bootPictureCss(src, { width: innerWidth, height: innerHeight });
  document.head.append(rules);
}

async function sharpen(src: string): Promise<void> {
  preload({ rel: 'preload', as: 'image', href: src, fetchPriority: 'high' });
  const picture = new Image();
  picture.src = src;
  await picture.decode();
  drawBehindLockup(src);
}

function inReaderLanguage(): Record<string, string> | undefined {
  const language = readerLanguage();
  return language ? { 'Accept-Language': language } : undefined;
}

function openSignIn(): void {
  const language = readerLanguage();
  const headers = inReaderLanguage();
  const glimpse = document.querySelector<HTMLMetaElement>('meta[name="opening"]');
  if (glimpse?.content) {
    drawBehindLockup(glimpse.content);
  }
  const draw = glimpse?.dataset.draw ?? crypto.getRandomValues(new Uint32Array(1))[0];
  const picture = splashPicture({ backdropUrl: `/api/images/splash/${draw}` });
  sharpen(picture).catch(() => undefined);
  void askAhead('/api/splash', { headers, search: `?draw=${draw}` });
  void askAhead('/api/auth/config', { headers });
  preloadScripts(PAGE_FILES.boot, 'high');
  const { scripts, words } = PAGE_FILES.ahead.signIn;
  const files = [...scripts, ...(words[language ?? ''] ?? [])];
  window.addEventListener('load', () => preloadInSteps(files), { once: true });
}

function filesOfHome(): string[] {
  const { scripts, words } = PAGE_FILES.ahead.home;
  const code = location.pathname === '/' ? scripts : [];
  return [...new Set([...PAGE_FILES.later, ...code, ...(words[readerLanguage() ?? ''] ?? [])])];
}

function openSession(accessToken: string): void {
  const headers = inReaderLanguage();
  const session = askAhead('/api/auth/token', { headers, body: { accessToken } });
  if (location.pathname === '/') {
    void askOnceSignedIn(session, homeAsks, { headers });
  } else {
    const asked = { headers, keptMs: REPEATED_ASK_KEPT_MS };
    void askOnceSignedIn(session, () => asksOf(location.pathname), asked);
  }
}

function openSignedIn(): void {
  preload({ rel: 'preload', as: 'style', href: PAGE_FILES.sheet });
  void showLook(PAGE_FILES.sheet);
  const accessToken = accessTokenHere();
  if (accessToken) {
    openSession(accessToken);
  }
  preloadScripts(PAGE_FILES.boot, 'high');
  setTimeout(preloadScripts, 0, filesOfHome(), 'low');
}

if (AT_SIGN_IN.has(location.pathname) && !holdsSession()) {
  openSignIn();
} else {
  openSignedIn();
}
