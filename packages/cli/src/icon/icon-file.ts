import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ICON_MAX_BYTES, isStillSvg } from '@kromatv/registry';

/** Where a module's icon is, whether or not it has one yet. */
export const iconPath = (dir: string): string => join(dir, 'icon.svg');

export function readIconFile(dir: string): string | null {
  const path = iconPath(dir);
  return existsSync(path) ? readFileSync(path, 'utf8') : null;
}

/** Throws on an icon a registry would refuse. */
export function checkIcon(svg: string): void {
  if (Buffer.byteLength(svg) > ICON_MAX_BYTES) {
    throw new Error(
      `the icon would be over ${ICON_MAX_BYTES / 1024} KB, the most a registry lists`,
    );
  }
  if (!isStillSvg(svg)) {
    throw new Error('the icon would hold a script or a picture from elsewhere');
  }
}

/** Replaces the module's icon in one step, so the dev loop never packs half of
 *  one. Throws on a file a registry would refuse. */
export function writeIconFile(dir: string, svg: string): void {
  checkIcon(svg);
  const whole = join(dir, '.icon.svg.new');
  writeFileSync(whole, svg);
  renameSync(whole, iconPath(dir));
}
