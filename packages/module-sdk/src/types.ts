// `ModuleManifest` as the server sends it, from `@kromatv/registry`, with the state only this
// endpoint reports.

import type { ConfigField, Manifest } from '@kromatv/registry';

export type { ConfigField } from '@kromatv/registry';

/** One thing a backend module contributes: the `point` it answers, and the `id`
 *  of this instance when the point takes several. A contribution the admin can
 *  add an instance of also carries UI metadata, so the add-picker is
 *  data-driven. */
export interface Contribution {
  point: string;
  id?: string;
  label?: string;
  fields?: ConfigField[];
  flow?: string;
}

/** A map of module id to semver range; a bare `"*"` means any version. Ranges
 *  are enforced on the backend, so the frontend registry reads only the id, for
 *  setup ordering. */
export type Dependencies = Record<string, string>;

/** A point a module calls: answered by any module whose `contributes` matches. */
export interface PointReq {
  point: string;
  id?: string;
}

/** The frontend remote a runtime-loaded module ships (Module Federation). The
 *  entry URL is derived by the host as `/modules/<id>/remoteEntry.js`. */
export interface FeRemote {
  module: string;
}

/** A backend module's self-description: the manifest contract, plus whether the
 *  server currently has it enabled. */
export type ModuleManifest = Manifest & {
  feRemote?: FeRemote;
  /** Whether the server currently has it enabled; runtime state, not manifest. */
  enabled?: boolean;
  /** Points this module `consumes` that no enabled module answers, as `point` or
   *  `point#id`. Absent when there are none. A module with entries here is
   *  installed and INERT: it runs and answers nothing useful, which is otherwise
   *  silent. */
  unmet?: string[];
};
