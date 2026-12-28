import { DurableObject } from 'cloudflare:workers';
import { type SignedIn, signIn } from './account';
import { CATALOGUE_HOST } from './catalogue';
import type { Env, VisitorCopy } from './env';
import { beginLife, count, isOver, type Life, readLife } from './life';
import type { CopyContainer, Fetcher, ObjectState } from './platform';
import { type Counters, readCounters, SIZE } from './spending';

const PORT = 4040;
// Inside the copy's own machine, where a container answers nothing but plain HTTP.
const INSIDE = 'http://server';
const HEALTH = `${INSIDE}/api/health`;
const CATALOGUE_CERTIFICATE = '/etc/cloudflare/certs/cloudflare-containers-ca.crt';
const START_TRIES = 450;
const BETWEEN_TRIES_MS = 200;
const COUNT_EVERY_MS = 60_000;
const SILENCE_MS = 3 * 60_000;

type Needs = Pick<Env, 'LEDGER' | 'PUBLIC_URL'>;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** One visitor's own copy of the KROMA server. It starts when they come in, reaches
 * nothing of the internet but the list of KROMA's modules, and is destroyed with all they changed
 * once they are gone. */
export class Copy extends DurableObject<Needs> implements VisitorCopy {
  private starting: Promise<boolean> | undefined;

  constructor(ctx: ObjectState, env: Needs) {
    super(ctx, env);
    const { container } = ctx;
    if (container?.running) {
      void ctx.blockConcurrencyWhile(() => container.setInactivityTimeout(SILENCE_MS));
    }
  }

  /** Starts the copy if there is room for it and signs its visitor in. Null when there is none. */
  async enter(from: string): Promise<SignedIn | null> {
    this.starting ??= this.start(from).finally(() => {
      this.starting = undefined;
    });
    if (!(await this.starting)) {
      return null;
    }
    await this.stay();
    return signIn((request) => this.ask(request));
  }

  /** Answers a request with the copy, which is over once it stopped. */
  override async fetch(request: Request): Promise<Response> {
    if (!this.machine.running) {
      return Response.json({ error: 'This demo is over.' }, { status: 410 });
    }
    return this.ask(request);
  }

  /** Notes that the visitor is still there. */
  stay(): Promise<boolean> {
    return this.note({ isPageClosed: false });
  }

  /** Notes that the visitor closed the page. */
  closePage(): Promise<boolean> {
    return this.note({ isPageClosed: true });
  }

  /** Destroys the copy and all that was changed in it. */
  async end(): Promise<void> {
    const life = await this.life();
    if (life) {
      await this.pay(life);
    }
    if (this.machine.running) {
      await this.machine.destroy();
    }
    await this.env.LEDGER.getByName('demo').strike(this.name);
    await this.ctx.storage.deleteAll();
  }

  override async alarm(): Promise<void> {
    const life = await this.life();
    if (!life || !this.machine.running || isOver(life, Date.now()) || !(await this.pay(life))) {
      return this.end();
    }
    await this.ctx.storage.setAlarm(Date.now() + COUNT_EVERY_MS);
  }

  private get machine(): CopyContainer {
    if (!this.ctx.container) {
      throw new Error('this object has no container');
    }
    return this.ctx.container;
  }

  private get name(): string {
    return this.ctx.id.toString();
  }

  private async life(): Promise<Life | null> {
    return readLife(await this.ctx.storage.get('life'));
  }

  private async note(news: Pick<Life, 'isPageClosed'>): Promise<boolean> {
    const life = await this.life();
    if (!life || !this.machine.running) {
      return false;
    }
    await this.remember({ ...life, ...news, seenAt: Date.now() });
    return true;
  }

  private remember(life: Life): Promise<void> {
    return this.ctx.storage.put('life', life);
  }

  private ask(request: Request): Promise<Response> {
    const { pathname, search } = new URL(request.url);
    const inside = new Request(`${INSIDE}${pathname}${search}`, request);
    return this.machine.getTcpPort(PORT).fetch(inside);
  }

  private async start(from: string): Promise<boolean> {
    if (this.machine.running) {
      return true;
    }
    if (!(await this.env.LEDGER.getByName('demo').admit(this.name, from))) {
      return false;
    }
    await this.remember(beginLife(Date.now()));
    await this.ctx.storage.setAlarm(Date.now() + COUNT_EVERY_MS);
    await this.openCatalogue(this.ctx.exports.Catalogue);
    this.machine.start({
      image: this.machine.images.server,
      instance: SIZE,
      enableInternet: false,
      env: { KROMA_WEB_URL: this.env.PUBLIC_URL, SSL_CERT_FILE: CATALOGUE_CERTIFICATE },
    });
    await this.machine.setInactivityTimeout(SILENCE_MS);
    const isUp = await this.answers(START_TRIES);
    if (!isUp) {
      await this.end();
    }
    return isUp;
  }

  private async openCatalogue(catalogue: Fetcher): Promise<void> {
    await this.machine.interceptOutboundHttp(CATALOGUE_HOST, catalogue);
    await this.machine.interceptOutboundHttps(CATALOGUE_HOST, catalogue);
  }

  private async answers(tries: number): Promise<boolean> {
    if (tries === 0) {
      return false;
    }
    const answer = await this.ask(new Request(HEALTH)).catch(() => null);
    await answer?.body?.cancel();
    if (answer?.ok) {
      return true;
    }
    await pause(BETWEEN_TRIES_MS);
    return this.answers(tries - 1);
  }

  private async counters(): Promise<Counters | null> {
    try {
      const process = await this.machine.exec(['cat', '/proc/stat', '/proc/net/dev']);
      return readCounters(new TextDecoder().decode((await process.output()).stdout));
    } catch {
      return null;
    }
  }

  private async pay(life: Life): Promise<boolean> {
    const counted = count(life, await this.counters(), Date.now());
    const latest = await this.life();
    if (!latest) {
      return false;
    }
    const { seenAt, isPageClosed } = latest;
    await this.remember({ ...counted.life, seenAt, isPageClosed });
    return this.env.LEDGER.getByName('demo').charge(this.name, counted.usage);
  }
}
