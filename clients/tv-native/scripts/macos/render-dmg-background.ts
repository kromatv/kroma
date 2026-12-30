import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const dir = new URL('dmg/', import.meta.url);
const drawing = new URL('background.svg', dir).href;
const viewport = { width: 2000, height: 1200 };

const SCALES = [
  [1, ''],
  [2, '@2x'],
] as const;

const browser = await chromium.launch();
try {
  await Promise.all(
    SCALES.map(async ([scale, suffix]) => {
      const page = await browser.newPage({ deviceScaleFactor: scale, viewport });
      await page.goto(drawing);
      const path = fileURLToPath(new URL(`background${suffix}.jpg`, dir));
      await page.screenshot({ path, quality: 90 });
      await page.close();
      console.log(`wrote ${path}`);
    }),
  );
} finally {
  await browser.close();
}
