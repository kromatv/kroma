import type { Plugin } from 'vite';
import { join } from '../src/lib/store-links.ts';
import { fetchBody } from './fetch-body.ts';
import { siteDataPlugin } from './site-data.ts';

const TIMEOUT_MS = 20_000;
const MAX_BYTES = 16 * 1024 * 1024;

const WITHOUT_A_CLEAR_YES = false;
const CANONICAL = `<link rel="canonical" href="${join.playStore}`;

async function isOnGooglePlay(): Promise<boolean> {
  try {
    const page = await fetchBody(join.playStore, { timeoutMs: TIMEOUT_MS, maxBytes: MAX_BYTES });
    return page.includes(CANONICAL);
  } catch {
    return WITHOUT_A_CLEAR_YES;
  }
}

/**
 * Serves `virtual:kroma-stores`: whether Google Play shows KROMA to someone who
 * is not a tester. Google answers 404 until the app is public, and a page that
 * asks for consent names no app. Without a clear yes the site offers the file,
 * which everyone can install, so Google's silence never stops a deploy.
 */
export const storesPlugin = (): Plugin =>
  siteDataPlugin<boolean>({
    name: 'kroma-stores',
    read: isOnGooglePlay,
    empty: WITHOUT_A_CLEAR_YES,
    render: (isPublic) => `export const isOnGooglePlay = ${isPublic};`,
    words: { missing: 'Stores unavailable', without: 'offering the files' },
  });
