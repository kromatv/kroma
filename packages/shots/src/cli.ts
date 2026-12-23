// Captures one screen across the shells a change touches, and hands back the
// markdown block a PR or issue carries.
//
//   bun run shots:pr about-hardware --route about --targets web,tizen,webos
//   bun run shots:pr about-hardware --route about --targets appletv,androidtv --keys ArrowDown,Enter
//
// The DOM targets need their dev server up (`bun run dev:tizen`, …); the native
// targets need the app already installed on the simulator or emulator. Neither
// is built here: a capture tool that also builds is a build tool that sometimes
// takes pictures.

import { join } from 'node:path';
import { captureAndroid } from './android';
import { captureApple } from './apple';
import { captureDom } from './dom';
import { markdown, publish } from './publish';
import { assertPng, assetName, type Capture, outDirFor, type Shot } from './shot';
import { type ShotRequest, shotRequest } from './shot-request';
import type { TargetKind } from './targets';

const REPO_DIR = new URL('../../..', import.meta.url).pathname;

const CAPTURE: Record<TargetKind, (capture: Capture) => Promise<void>> = {
  dom: captureDom,
  apple: captureApple,
  android: captureAndroid,
};

async function captureAll({ slug, targets, ...asked }: ShotRequest): Promise<Shot[]> {
  const outDir = outDirFor(REPO_DIR, slug);
  const shots: Shot[] = [];
  for (const target of targets) {
    const file = join(outDir, assetName(slug, target.id));
    console.log(`${target.id} …`);
    await CAPTURE[target.kind]({ ...asked, target, file });
    assertPng(file, target.id);
    shots.push({ targetId: target.id, label: target.label, file });
    console.log(`  -> ${file}`);
  }
  return shots;
}

async function main(argv: string[]): Promise<void> {
  const request = shotRequest(argv);
  const { slug, repo, upload } = request;
  const shots = await captureAll(request);
  console.log(`\n${'-'.repeat(60)}\n`);
  if (upload) {
    console.log(await publish(repo, shots, slug));
    return;
  }
  const local = shots.map((shot) => shot.file);
  console.log(markdown(shots, local, slug));
  console.log('\n(local only - pass --publish to upload and get working links)');
}

try {
  await main(process.argv.slice(2));
} catch (error: unknown) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
