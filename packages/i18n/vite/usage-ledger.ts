import { writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { searchForWorkspaceRoot } from 'vite';
import type { Usage } from './scan.ts';
import { type BuildUsage, type ImportGraph, overBoot, renderUsage, usageByChunk } from './usage.ts';

export interface UsageLimits {
  report?: string;
  boot?: number;
}

/** What the ledger asks of the build that just bundled. */
export interface BundledBuild {
  environment: { name: string; config: { root: string } };
  getModuleInfo(id: string): { importers: readonly string[]; isEntry: boolean } | null;
}

function graphOf(build: BundledBuild): ImportGraph {
  const base = searchForWorkspaceRoot(build.environment.config.root);
  return {
    importers: (id) => build.getModuleInfo(id)?.importers ?? [],
    isEntry: (id) => build.getModuleInfo(id)?.isEntry === true,
    label: (id) => relative(base, id),
  };
}

/** What each module of a build names of the catalogs, noted as it is
 *  transformed, then written and judged once the chunks are known. */
export class UsageLedger {
  private readonly limits: UsageLimits;
  private readonly byModule = new Map<string, Usage>();
  private readonly reports: Record<string, BuildUsage> = {};

  constructor(limits: UsageLimits) {
    this.limits = limits;
  }

  note(id: string, named: Usage): void {
    if (this.isKept) {
      this.byModule.set(id, named);
    }
  }

  /** Writes the report, and answers why the build must fail, or null. Only the
   *  client build has a first screen to hold to the limit. */
  close(
    build: BundledBuild,
    bundle: Parameters<typeof usageByChunk>[0],
    keys: ReadonlyMap<string, readonly string[]>,
  ): string | null {
    if (!this.isKept) {
      return null;
    }
    const { report, boot } = this.limits;
    const { name } = build.environment;
    const built = usageByChunk(bundle, this.byModule, keys, graphOf(build));
    this.reports[name] = built;
    if (report) {
      writeFileSync(report, renderUsage(this.reports));
    }
    return boot !== undefined && name === 'client' ? overBoot(built.boot, boot) : null;
  }

  private get isKept(): boolean {
    return this.limits.report !== undefined || this.limits.boot !== undefined;
  }
}
