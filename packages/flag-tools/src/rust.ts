import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Flags } from './list.ts';

const RUST = 'server/crates/kroma-domain/src/flags/declared.rs';

/** `previewClips` as Rust names it: `PreviewClips`. */
export function variantOf(key: string): string {
  return `${key.charAt(0).toUpperCase()}${key.slice(1)}`;
}

/** The flag that Rust names `variant`, and the apps by its own key. */
export function keyOf(variant: string): string {
  return `${variant.charAt(0).toLowerCase()}${variant.slice(1)}`;
}

/** The enum the server is written against, one variant for each flag. */
export function renderRust(flags: Flags): string {
  const variants = Object.entries(flags).map(([key, stage]) => ({
    key,
    name: variantOf(key),
    stage: variantOf(stage),
  }));
  const lines = (line: (flag: (typeof variants)[number]) => string) => variants.map(line).join('');
  return `//! Written by \`bun run flags\`, never by hand.

use super::Stage;

/// A feature an owner can turn on and off.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Flag {
${lines(({ name }) => `    ${name},\n`)}}

impl Flag {
    pub const ALL: &[Flag] = &[
${lines(({ name }) => `        Flag::${name},\n`)}    ];

    const DECLARED: [(&'static str, Stage); Self::ALL.len()] = [
${lines(({ key, stage }) => `        ("${key}", Stage::${stage}),\n`)}    ];

    pub(super) fn declared(self) -> (&'static str, Stage) {
        Self::DECLARED[self as usize]
    }
}
`;
}

export function writeRust(root: string, flags: Flags): void {
  writeFileSync(join(root, RUST), renderRust(flags));
}

export function isRustCurrent(root: string, flags: Flags): boolean {
  return readFileSync(join(root, RUST), 'utf8') === renderRust(flags);
}
