import type { SignedIn } from './account';
import type { Limits } from './ledger';
import type { Fetcher, ObjectNamespace, RateLimit } from './platform';
import type { Usage } from './spending';

/** One visitor's server, as the door asks it. */
export interface VisitorCopy {
  enter(from: string): Promise<SignedIn | null>;
  fetch(request: Request): Promise<Response>;
  stay(): Promise<boolean>;
  closePage(): Promise<boolean>;
  end(): Promise<void>;
}

/** What the copies cost together, as each of them asks it. */
export interface Ledger {
  admit(copy: string, from: string): Promise<boolean>;
  charge(copy: string, usage: Usage): Promise<boolean>;
  strike(copy: string): Promise<void>;
}

export interface Env {
  COPIES: ObjectNamespace<VisitorCopy>;
  LEDGER: ObjectNamespace<Ledger>;
  ASSETS: Fetcher;
  ENTRANCE: RateLimit;
  PUBLIC_URL: string;
  WATCH_SERVER: string;
  LIMITS: Limits;
  VISITOR_KEY: string;
}
