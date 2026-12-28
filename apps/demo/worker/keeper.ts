import { DurableObject } from 'cloudflare:workers';
import type { Env, Ledger } from './env';
import { type Book, charge, hasRoom, openBook, strike } from './ledger';
import { log } from './log';
import type { Usage } from './spending';

/** The one that knows what every copy has cost, and refuses the next one past the limits. */
export class Keeper extends DurableObject<Pick<Env, 'LIMITS'>> implements Ledger {
  /** Counts `copy` in, unless there is no room or no money left for it. */
  async admit(copy: string, from: string): Promise<boolean> {
    const book = await this.open();
    if (!hasRoom(book, this.env.LIMITS, from)) {
      return false;
    }
    const running = { ...book.running, [copy]: { from, heardAt: Date.now() } };
    await this.write({ ...book, running });
    return true;
  }

  /** Writes down what `copy` used, and says whether it may go on. */
  async charge(copy: string, usage: Usage): Promise<boolean> {
    const entry = { copy, usage, now: Date.now() };
    const { book, mayGoOn } = charge(await this.open(), entry, this.env.LIMITS);
    await this.write(book);
    const { spentToday, spentThisMonth, running } = book;
    log({ spentToday, spentThisMonth, copies: Object.keys(running).length });
    return mayGoOn;
  }

  /** Takes `copy` off the list of those that run. */
  async strike(copy: string): Promise<void> {
    await this.write(strike(await this.open(), copy));
  }

  private async open(): Promise<Book> {
    return openBook(await this.ctx.storage.get('book'), Date.now());
  }

  private write(book: Book): Promise<void> {
    return this.ctx.storage.put('book', book);
  }
}
