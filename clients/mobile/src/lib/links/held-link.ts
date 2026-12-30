import { createHeld } from './held';

/** A page of a server that a link opened the app for. `approved` once the
 *  person agreed to go to that server, `offered` once the profile it leads to
 *  was opened for them. */
export interface HeldLink {
  page: URL;
  approved: boolean;
  offered?: boolean;
}

const link = createHeld<HeldLink>();

/** Keeps a link until the app can follow it. A newer one takes its place, and
 *  null lets go of it. */
export const holdLink = link.hold;

/** The link waiting to be followed. */
export const useHeldLink = link.use;
